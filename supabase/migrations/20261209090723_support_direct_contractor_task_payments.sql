-- Allow contractor payments against either an accepted tender bid or a direct subcontractor assignment.
-- Existing bid-based payments remain unchanged; no synthetic bids are created.
begin;

alter table public.project_financial_entries
  add column if not exists related_task_id uuid;

alter table public.project_financial_entries
  add constraint project_financial_entries_related_task_id_fkey
  foreign key (related_task_id) references public.project_tasks(id) on delete restrict;

alter table public.project_financial_entries
  drop constraint if exists project_financial_entries_contractor_payment_bid_check;

alter table public.project_financial_entries
  add constraint project_financial_entries_contractor_payment_reference_check
  check (
    (entry_type = 'contractor_payment'
      and ((related_bid_id is not null) <> (related_task_id is not null)))
    or
    (entry_type <> 'contractor_payment'
      and related_bid_id is null and related_task_id is null)
  );

create index if not exists project_financial_entries_related_task_payment_idx
  on public.project_financial_entries (related_task_id)
  where entry_type = 'contractor_payment' and related_task_id is not null;

create or replace function public.validate_contractor_payment_against_awarded_bid()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_bid public.project_task_bids%rowtype;
  v_task public.project_tasks%rowtype;
  v_project_company uuid;
  v_paid numeric;
  v_old_lock text;
  v_new_lock text;
begin
  if new.entry_type <> 'contractor_payment' then
    return new;
  end if;

  if (new.related_bid_id is not null) = (new.related_task_id is not null) then
    raise exception 'يجب ربط مستحق المقاول بعرض معتمد أو بمهمة مسندة مباشرة، وليس كليهما.';
  end if;

  if new.related_bid_id is not null then
    v_new_lock := 'bid:' || new.related_bid_id::text;
    if tg_op = 'UPDATE' and old.entry_type = 'contractor_payment'
       and old.related_bid_id is not null and old.related_bid_id <> new.related_bid_id then
      v_old_lock := 'bid:' || old.related_bid_id::text;
      if v_old_lock < v_new_lock then
        perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_old_lock, 0));
        perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_new_lock, 0));
      else
        perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_new_lock, 0));
        perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_old_lock, 0));
      end if;
    else
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_new_lock, 0));
    end if;

    select b.* into v_bid
    from public.project_task_bids b
    where b.id = new.related_bid_id and b.status = 'accepted'
    for share;

    if not found then
      raise exception 'العرض المرتبط غير موجود أو غير معتمد.';
    end if;

    select p.company_id into v_project_company
    from public.projects p where p.id = v_bid.project_id;

    if new.project_id is distinct from v_bid.project_id
       or new.related_company_id is distinct from v_bid.contractor_company_id
       or new.currency is distinct from v_bid.currency
       or new.company_id is distinct from v_project_company then
      raise exception 'بيانات المشروع أو المقاول أو العملة لا تطابق العرض المعتمد.';
    end if;

    select coalesce(sum(e.amount), 0) into v_paid
    from public.project_financial_entries e
    where e.related_bid_id = new.related_bid_id
      and e.entry_type = 'contractor_payment'
      and e.id <> new.id;

    if v_paid + new.amount > v_bid.amount then
      raise exception 'قيمة الدفعة تتجاوز المتبقي من العرض المعتمد. قيمة العرض: %, المدفوع سابقاً: %, المتبقي: %.',
        v_bid.amount, v_paid, greatest(v_bid.amount - v_paid, 0);
    end if;

    return new;
  end if;

  -- Serialize direct-assignment payments on the task.
  v_new_lock := 'task:' || new.related_task_id::text;
  if tg_op = 'UPDATE' and old.entry_type = 'contractor_payment'
     and old.related_task_id is not null and old.related_task_id <> new.related_task_id then
    v_old_lock := 'task:' || old.related_task_id::text;
    if v_old_lock < v_new_lock then
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_old_lock, 0));
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_new_lock, 0));
    else
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_new_lock, 0));
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_old_lock, 0));
    end if;
  else
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_new_lock, 0));
  end if;

  select t.* into v_task
  from public.project_tasks t
  join public.projects p on p.id = t.project_id
  where t.id = new.related_task_id
    and t.project_id = new.project_id
    and p.company_id = new.company_id
    and p.currency = new.currency
  for share of t, p;

  if not found then
    raise exception 'المهمة لا تتبع المشروع أو الشركة أو العملة المحددة.';
  end if;

  if v_task.execution_mode <> 'subcontractor'
     or v_task.bidding_status <> 'awarded'
     or v_task.assigned_company_id is null
     or v_task.assigned_company_id is distinct from new.related_company_id then
    raise exception 'المهمة ليست مسندة مباشرة إلى المقاول المحدد أو لم تعتمد بعد.';
  end if;

  if exists (
    select 1 from public.project_task_bids b
    where b.task_id = v_task.id and b.status = 'accepted'
  ) then
    raise exception 'هذه المهمة رُسّيت عبر عرض سعر؛ اربط الدفعة بالعرض المعتمد.';
  end if;

  select coalesce(sum(e.amount), 0) into v_paid
  from public.project_financial_entries e
  where e.related_task_id = new.related_task_id
    and e.entry_type = 'contractor_payment'
    and e.id <> new.id;

  if v_paid + new.amount > v_task.budget then
    raise exception 'قيمة الدفعة تتجاوز ميزانية المهمة. الميزانية: %, المدفوع سابقاً: %, المتبقي: %.',
      v_task.budget, v_paid, greatest(v_task.budget - v_paid, 0);
  end if;

  return new;
end;
$function$;

commit;
