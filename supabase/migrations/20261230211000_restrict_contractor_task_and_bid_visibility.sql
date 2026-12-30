-- Restrict contractor task visibility to tasks assigned to their company.
drop policy if exists project_tasks_select on public.project_tasks;
create policy project_tasks_select on public.project_tasks
for select to authenticated
using (
  exists (
    select 1 from public.projects p where p.id = project_tasks.project_id and (
      public.has_company_role(p.company_id, array['owner','admin','manager']::text[])
      or exists (
        select 1 from public.project_members pm
        join public.company_members cm on cm.company_id = p.company_id
          and cm.user_id = pm.user_id and cm.role = pm.role
        where pm.project_id = p.id and pm.user_id = (select auth.uid())
      )
      or exists (
        select 1 from public.company_members cm
        join public.clients c on c.company_id = cm.company_id and c.user_id = cm.user_id
        where cm.company_id = p.company_id and cm.user_id = (select auth.uid())
          and cm.role = 'client' and c.id = p.client_id
      )
      or (
        project_tasks.assigned_company_id is not null
        and exists (
          select 1 from public.project_contractors pc
          join public.company_members contractor_member
            on contractor_member.company_id = pc.contractor_company_id
           and contractor_member.user_id = (select auth.uid())
          where pc.project_id = p.id
            and pc.contractor_company_id = project_tasks.assigned_company_id
            and pc.status = 'accepted'
        )
      )
    )
  )
);

-- Keep contractor bids private to the bidding company; assigned engineers and managers can review them.
drop policy if exists project_task_bids_select on public.project_task_bids;
create policy project_task_bids_select on public.project_task_bids
for select to authenticated
using (
  exists (select 1 from public.projects p where p.id = project_task_bids.project_id
    and public.has_company_role(p.company_id, array['owner','admin','manager']::text[]))
  or exists (
    select 1 from public.project_members pm
    join public.projects p on p.id = pm.project_id
    join public.company_members cm on cm.company_id = p.company_id
      and cm.user_id = pm.user_id and cm.role = pm.role
    where pm.project_id = project_task_bids.project_id and pm.user_id = (select auth.uid())
  )
  or exists (select 1 from public.company_members cm
    where cm.company_id = project_task_bids.contractor_company_id and cm.user_id = (select auth.uid()))
);
