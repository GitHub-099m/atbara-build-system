-- Keep project task status synchronized with progress updates.
-- The previous function updated progress but did not persist the calculated task status.
create or replace function public.update_project_task_progress(
  p_project_id uuid,
  p_task_id uuid,
  p_progress integer
)
returns table(
  task_id uuid,
  stage_id uuid,
  task_progress numeric,
  stage_progress numeric,
  task_status text,
  stage_status text
)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_company_id uuid;
  v_stage_id uuid;
  v_average numeric;
  v_task_status text;
  v_stage_status text;
  v_previous_task_status text;
  v_previous_stage_status text;
begin
  if auth.uid() is null then
    raise exception 'يجب تسجيل الدخول';
  end if;
  if p_project_id is null or p_task_id is null or p_progress is null or p_progress < 0 or p_progress > 100 then
    raise exception 'بيانات تحديث الإنجاز غير صحيحة';
  end if;

  select p.company_id into v_company_id
  from public.projects p where p.id = p_project_id;
  if not found then raise exception 'المشروع غير موجود'; end if;
  if not public.has_company_role(v_company_id, array['owner','admin','manager']::text[]) then
    raise exception 'ليس لديك صلاحية إدارة تقدم المشروع';
  end if;

  select s.id, s.status into v_stage_id, v_previous_stage_status
  from public.project_stages s
  join public.project_tasks t on t.stage_id = s.id and t.project_id = s.project_id
  where t.id = p_task_id and t.project_id = p_project_id
  for update of s;
  if not found then raise exception 'العمل غير موجود في هذا المشروع'; end if;

  select t.status into v_previous_task_status
  from public.project_tasks t
  where t.id = p_task_id and t.project_id = p_project_id and t.stage_id = v_stage_id
  for update;
  if not found then raise exception 'العمل غير موجود في هذه المرحلة'; end if;

  v_task_status := case
    when p_progress >= 100 then 'completed'
    when v_previous_task_status = 'paused' then 'paused'
    when p_progress > 0 then 'active'
    else 'pending'
  end;

  update public.project_tasks
  set progress = p_progress, status = v_task_status
  where id = p_task_id and project_id = p_project_id and stage_id = v_stage_id;

  select round(avg(t.progress)) into v_average
  from public.project_tasks t
  where t.project_id = p_project_id and t.stage_id = v_stage_id;

  v_stage_status := case
    when v_average >= 100 then 'completed'
    when v_previous_stage_status = 'paused' then 'paused'
    when v_average > 0 then 'active'
    else 'pending'
  end;

  update public.project_stages
  set progress = coalesce(v_average, 0), status = v_stage_status
  where id = v_stage_id and project_id = p_project_id;

  return query select p_task_id, v_stage_id, p_progress::numeric, coalesce(v_average,0), v_task_status, v_stage_status;
end;
$function$;
