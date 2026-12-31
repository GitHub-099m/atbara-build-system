-- Enforce tender bid numeric limits inside the database RPC as well as the web action.
-- RPCs can be called directly, so server-action validation alone is insufficient.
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
set search_path = ''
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

  if p_amount is null or p_amount <= 0 or p_amount > 9007199254740991
     or p_duration_days is null or p_duration_days <= 0 or p_duration_days > 36500 then
    raise exception 'السعر أو مدة التنفيذ خارج الحدود المسموحة';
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
