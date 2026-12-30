-- Keep stage rollups consistent when an awarded subcontractor reports progress.
create or replace function public.update_contractor_project_task_progress(
  p_task_id uuid,
  p_progress integer
)
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_user_id uuid := auth.uid();
  v_project_id uuid;
  v_stage_id uuid;
  v_company_id uuid;
  v_previous_stage_status text;
  v_average numeric;
begin
  if v_user_id is null then
    raise exception 'يجب تسجيل الدخول أولاً';
  end if;
  if p_task_id is null or p_progress is null or p_progress < 0 or p_progress > 100 then
    raise exception 'نسبة الإنجاز يجب أن تكون بين 0 و100';
  end if;

  select t.project_id, t.stage_id, t.assigned_company_id, s.status
    into v_project_id, v_stage_id, v_company_id, v_previous_stage_status
  from public.project_tasks t
  join public.project_stages s
    on s.id = t.stage_id and s.project_id = t.project_id
  join public.project_contractors pc
    on pc.project_id = t.project_id
   and pc.contractor_company_id = t.assigned_company_id
   and pc.status = 'accepted'
  where t.id = p_task_id
    and t.bidding_status = 'awarded'
    and t.execution_mode = 'subcontractor'
    and t.assigned_company_id is not null
  for update of t, s;

  if v_project_id is null then
    raise exception 'العمل غير مسند إلى مقاول معتمد أو لم يعد متاحاً';
  end if;

  if not exists (
    select 1 from public.company_members cm
    where cm.company_id = v_company_id
      and cm.user_id = v_user_id
      and cm.role in ('owner','admin','manager','engineer','supervisor','contractor')
  ) then
    raise exception 'لا تملك شركتك صلاحية تحديث هذا العمل';
  end if;

  update public.project_tasks
  set progress = p_progress,
      status = case
        when p_progress = 100 then 'completed'
        when p_progress > 0 then 'active'
        else 'pending'
      end
  where id = p_task_id
    and project_id = v_project_id
    and stage_id = v_stage_id
    and assigned_company_id = v_company_id
    and bidding_status = 'awarded';

  select round(avg(t.progress)) into v_average
  from public.project_tasks t
  where t.project_id = v_project_id and t.stage_id = v_stage_id;

  update public.project_stages
  set progress = coalesce(v_average, 0),
      status = case
        when coalesce(v_average, 0) >= 100 then 'completed'
        when v_previous_stage_status = 'paused' then 'paused'
        when coalesce(v_average, 0) > 0 then 'active'
        else 'pending'
      end
  where id = v_stage_id and project_id = v_project_id;
end;
$function$;
