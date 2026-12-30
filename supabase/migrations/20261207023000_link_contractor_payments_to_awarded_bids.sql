-- Tie every contractor payment to an accepted bid and enforce the awarded ceiling.
alter table public.project_financial_entries
  add column if not exists related_bid_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.project_financial_entries'::regclass and conname = 'project_financial_entries_related_bid_id_fkey') then
    alter table public.project_financial_entries add constraint project_financial_entries_related_bid_id_fkey
      foreign key (related_bid_id) references public.project_task_bids(id) on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.project_financial_entries'::regclass and conname = 'project_financial_entries_contractor_payment_bid_check') then
    alter table public.project_financial_entries add constraint project_financial_entries_contractor_payment_bid_check
      check ((entry_type = 'contractor_payment' and related_bid_id is not null) or (entry_type <> 'contractor_payment' and related_bid_id is null));
  end if;
end $$;

create or replace function public.validate_contractor_payment_against_awarded_bid()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_bid public.project_task_bids%rowtype;
  v_project_company uuid;
  v_paid numeric;
begin
  if new.entry_type <> 'contractor_payment' then return new; end if;
  if new.related_bid_id is null then raise exception 'يجب ربط مستحق المقاول بعرض سعر معتمد.'; end if;

  perform pg_advisory_xact_lock(hashtextextended(new.related_bid_id::text, 0));
  select b.* into v_bid from public.project_task_bids b
    where b.id = new.related_bid_id and b.status = 'accepted' for share;
  if not found then raise exception 'العرض المرتبط غير موجود أو غير معتمد.'; end if;

  select p.company_id into v_project_company from public.projects p where p.id = v_bid.project_id;
  if new.project_id <> v_bid.project_id or new.related_company_id <> v_bid.contractor_company_id
     or new.currency <> v_bid.currency or new.company_id <> v_project_company then
    raise exception 'بيانات المشروع أو المقاول أو العملة لا تطابق العرض المعتمد.';
  end if;

  select coalesce(sum(e.amount), 0) into v_paid from public.project_financial_entries e
    where e.related_bid_id = new.related_bid_id and e.entry_type = 'contractor_payment' and e.id <> new.id;
  if v_paid + new.amount > v_bid.amount then
    raise exception 'قيمة الدفعة تتجاوز المتبقي من العرض المعتمد. قيمة العرض: %, المدفوع سابقاً: %, المتبقي: %.',
      v_bid.amount, v_paid, greatest(v_bid.amount - v_paid, 0);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_contractor_payment_award on public.project_financial_entries;
create trigger trg_validate_contractor_payment_award
before insert or update of entry_type, related_bid_id, related_company_id, project_id, company_id, currency, amount
on public.project_financial_entries for each row
execute function public.validate_contractor_payment_against_awarded_bid();

-- Prevent reducing or cancelling an awarded bid after payments have been recorded.
create or replace function public.prevent_awarded_bid_change_after_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_paid numeric;
begin
  if old.status = 'accepted' then
    select coalesce(sum(e.amount), 0) into v_paid
    from public.project_financial_entries e
    where e.related_bid_id = old.id and e.entry_type = 'contractor_payment';

    if v_paid > 0 and (
      new.status <> 'accepted'
      or new.amount < v_paid
      or new.project_id <> old.project_id
      or new.contractor_company_id <> old.contractor_company_id
      or new.currency <> old.currency
    ) then
      raise exception 'لا يمكن تغيير العرض المعتمد أو إلغاءه بعد تسجيل دفعات عليه. المدفوع حالياً: %', v_paid;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_awarded_bid_change_after_payment on public.project_task_bids;
create trigger trg_prevent_awarded_bid_change_after_payment
before update of status, amount, project_id, contractor_company_id, currency
on public.project_task_bids
for each row
execute function public.prevent_awarded_bid_change_after_payment();
