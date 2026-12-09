-- Harden trigger-only stage progress helpers against search_path shadowing.
-- These functions are invoked by project_tasks triggers and are not client RPCs.

create or replace function public.recalculate_project_stage_progress(
  p_project_id uuid,
  p_stage_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_average numeric;
  v_stage_status text;
begin
  if p_project_id is null or p_stage_id is null then
    return;
  end if;

  select pg_catalog.round(pg_catalog.avg(t.progress))
    into v_average
  from public.project_tasks as t
  where t.project_id = p_project_id
    and t.stage_id = p_stage_id;

  select s.status
    into v_stage_status
  from public.project_stages as s
  where s.id = p_stage_id
    and s.project_id = p_project_id
  for update;

  if not found then
    return;
  end if;

  update public.project_stages as s
  set progress = coalesce(v_average, 0),
      status = case
        when coalesce(v_average, 0) >= 100 then 'completed'
        when v_stage_status = 'paused' then 'paused'
        when coalesce(v_average, 0) > 0 then 'active'
        else 'pending'
      end
  where s.id = p_stage_id
    and s.project_id = p_project_id;
end;
$function$;

create or replace function public.refresh_stage_progress_after_task_membership_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    perform public.recalculate_project_stage_progress(new.project_id, new.stage_id);
  elsif tg_op = 'DELETE' then
    perform public.recalculate_project_stage_progress(old.project_id, old.stage_id);
  else
    if old.project_id is distinct from new.project_id
       or old.stage_id is distinct from new.stage_id then
      perform public.recalculate_project_stage_progress(old.project_id, old.stage_id);
      perform public.recalculate_project_stage_progress(new.project_id, new.stage_id);
    end if;
  end if;
  return null;
end;
$function$;

revoke all on function public.recalculate_project_stage_progress(uuid, uuid)
  from public, anon, authenticated;
revoke all on function public.refresh_stage_progress_after_task_membership_change()
  from public, anon, authenticated;