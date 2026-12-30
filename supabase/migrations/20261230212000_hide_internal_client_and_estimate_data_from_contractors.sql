-- Do not expose client contact records or internal estimates to external contractors.
drop policy if exists clients_select on public.clients;
create policy clients_select on public.clients
for select to authenticated using (
  public.has_company_role(company_id,array['owner','admin','manager']::text[])
  or user_id = (select auth.uid())
  or exists (
    select 1 from public.projects p
    join public.project_members pm on pm.project_id = p.id
    join public.company_members cm on cm.company_id = p.company_id
      and cm.user_id = pm.user_id and cm.role = pm.role
    where p.client_id = clients.id and pm.user_id = (select auth.uid())
  )
);

drop policy if exists estimates_select on public.estimates;
create policy estimates_select on public.estimates
for select to authenticated using (
  (project_id is not null and exists (
    select 1 from public.projects p where p.id = estimates.project_id and (
      public.has_company_role(p.company_id,array['owner','admin','manager']::text[])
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
    )
  ))
  or (project_id is null and public.has_company_role(company_id,array['owner','admin','manager']::text[]))
);
