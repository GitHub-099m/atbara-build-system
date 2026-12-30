create or replace function public.can_view_open_project_task(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select auth.uid() is not null and exists (
    select 1
    from public.projects p
    join public.company_members cm
      on cm.company_id <> p.company_id
     and cm.user_id = (select auth.uid())
     and cm.role in ('owner','admin','manager','contractor')
    where p.id = p_project_id
      and exists (
        select 1 from public.project_tasks t
        where t.project_id = p.id
          and t.bidding_status = 'open'
          and (t.bid_deadline is null or t.bid_deadline > now())
          and t.assigned_company_id is null
      )
  );
$function$;
