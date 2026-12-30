-- Restrict the external tender marketplace to contractor-company team roles.
-- Company owners/admins/managers may act for their contracting company;
-- engineers, supervisors and clients cannot browse or submit bids on its behalf.

create or replace function public.list_open_project_task_tenders()
returns table (
  task_id uuid,
  project_id uuid,
  task_name text,
  trade_category text,
  quantity numeric,
  unit text,
  specifications text,
  budget numeric,
  currency text,
  bid_deadline timestamptz,
  stage_name text
)
language sql
stable
security definer
set search_path to ''
as $function$
  select t.id, t.project_id, t.name, t.trade_category, t.quantity, t.unit,
         coalesce(t.specifications, t.description), t.budget, coalesce(p.currency, 'SDG'),
         t.bid_deadline, s.name
  from public.project_tasks t
  join public.projects p on p.id = t.project_id
  left join public.project_stages s on s.id = t.stage_id and s.project_id = t.project_id
  where auth.uid() is not null
    and t.bidding_status = 'open'
    and t.assigned_company_id is null
    and (t.bid_deadline is null or t.bid_deadline > now())
    and exists (
      select 1
      from public.company_members cm
      where cm.user_id = auth.uid()
        and cm.company_id <> p.company_id
        and cm.role in ('owner','admin','manager','contractor')
    );
$function$;

create or replace function public.can_submit_project_task_bid(
  p_project_id uuid,
  p_task_id uuid,
  p_contractor_company_id uuid,
  p_submitted_by uuid
)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select p_submitted_by = auth.uid()
    and exists (
      select 1
      from public.company_members cm
      join public.projects p on p.id = p_project_id
      join public.project_tasks t
        on t.id = p_task_id and t.project_id = p.id
      where cm.company_id = p_contractor_company_id
        and cm.user_id = auth.uid()
        and cm.company_id <> p.company_id
        and cm.role in ('owner','admin','manager','contractor')
        and t.bidding_status = 'open'
        and (t.bid_deadline is null or t.bid_deadline > now())
        and t.assigned_company_id is null
    );
$function$;

create or replace function public.submit_project_task_bid(
  p_task_id uuid,
  p_contractor_company_id uuid,
  p_amount numeric,
  p_currency text,
  p_duration_days integer,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_project_id uuid;
  v_primary_company_id uuid;
  v_bid_id uuid;
  v_notes text;
begin
  if auth.uid() is null then
    raise exception 'يجب تسجيل الدخول';
  end if;

  if p_amount is null or p_amount <= 0
     or p_duration_days is null or p_duration_days <= 0 then
    raise exception 'السعر ومدة التنفيذ يجب أن يكونا أكبر من صفر';
  end if;

  if p_currency not in ('SDG','USD','SAR') then
    raise exception 'العملة غير مدعومة';
  end if;

  v_notes := nullif(trim(p_notes), '');
  if v_notes is not null and char_length(v_notes) > 2000 then
    raise exception 'الملاحظات تتجاوز الحد المسموح (2000 حرف)';
  end if;

  select t.project_id, p.company_id
    into v_project_id, v_primary_company_id
  from public.project_tasks t
  join public.projects p on p.id = t.project_id
  where t.id = p_task_id
    and t.bidding_status = 'open'
    and t.assigned_company_id is null
    and (t.bid_deadline is null or t.bid_deadline > now())
  for update of t;

  if v_project_id is null then
    raise exception 'المنافسة غير متاحة أو انتهى موعدها';
  end if;

  if p_contractor_company_id = v_primary_company_id or not exists (
    select 1 from public.company_members cm
    where cm.company_id = p_contractor_company_id
      and cm.user_id = auth.uid()
      and cm.role in ('owner','admin','manager','contractor')
  ) then
    raise exception 'تقديم العروض متاح لمالك أو مدير أو عضو المقاولات في الشركة فقط';
  end if;

  insert into public.project_task_bids
    (project_id, task_id, contractor_company_id, submitted_by,
     amount, currency, duration_days, notes, status, updated_at)
  values
    (v_project_id, p_task_id, p_contractor_company_id, auth.uid(),
     p_amount, p_currency, p_duration_days, v_notes, 'pending', now())
  on conflict (task_id, contractor_company_id) do update
    set amount = excluded.amount,
        currency = excluded.currency,
        duration_days = excluded.duration_days,
        notes = excluded.notes,
        updated_at = now()
    where public.project_task_bids.status = 'pending'
      and public.project_task_bids.submitted_by = auth.uid()
  returning id into v_bid_id;

  if v_bid_id is null then
    raise exception 'لا يمكن تعديل العرض بعد إغلاقه أو إرساله بواسطة عضو آخر';
  end if;

  return v_bid_id;
end;
$function$;

drop policy if exists project_task_bids_select on public.project_task_bids;
create policy project_task_bids_select on public.project_task_bids
for select to authenticated
using (
  exists (
    select 1 from public.projects p
    where p.id = project_task_bids.project_id
      and public.has_company_role(p.company_id, array['owner','admin','manager']::text[])
  )
  or exists (
    select 1
    from public.project_members pm
    join public.projects p on p.id = pm.project_id
    join public.company_members cm
      on cm.company_id = p.company_id
     and cm.user_id = pm.user_id
     and cm.role = pm.role
    where pm.project_id = project_task_bids.project_id
      and pm.user_id = (select auth.uid())
  )
  or exists (
    select 1 from public.company_members cm
    where cm.company_id = project_task_bids.contractor_company_id
      and cm.user_id = (select auth.uid())
      and cm.role in ('owner','admin','manager','contractor')
  )
);
