create or replace function public.validate_contractor_payment_against_awarded_bid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bid public.project_task_bids%rowtype;
  v_project_company uuid;
  v_paid numeric;
begin
  if new.entry_type <> 'contractor_payment' then
    return new;
  end if;

  if new.related_bid_id is null then
    raise exception 'يجب ربط مستحق المقاول بعرض سعر معتمد.';
  end if;

  -- Serialize changes against both the old and new bid when a payment is moved.
  -- Lock UUIDs in a stable order to avoid deadlocks.
  if tg_op = 'UPDATE'
     and old.entry_type = 'contractor_payment'
     and old.related_bid_id is not null
     and old.related_bid_id <> new.related_bid_id then
    if old.related_bid_id < new.related_bid_id then
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(old.related_bid_id::text, 0));
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.related_bid_id::text, 0));
    else
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.related_bid_id::text, 0));
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(old.related_bid_id::text, 0));
    end if;
  else
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.related_bid_id::text, 0));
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
end;
$$;

revoke all on function public.validate_contractor_payment_against_awarded_bid() from public, anon, authenticated;
