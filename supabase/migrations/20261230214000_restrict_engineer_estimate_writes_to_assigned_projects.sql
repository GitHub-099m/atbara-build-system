-- Restrict engineer estimate writes to projects explicitly assigned to them.
-- Company managers retain company-wide estimate management.
drop policy if exists estimates_insert on public.estimates;
create policy estimates_insert on public.estimates
for insert to authenticated
with check (
  public.has_company_role(company_id, array['owner','admin','manager']::text[])
  or (
    project_id is not null
    and exists (
      select 1
      from public.projects p
      join public.project_members pm on pm.project_id = p.id
      join public.company_members cm
        on cm.company_id = p.company_id
       and cm.user_id = pm.user_id
       and cm.role = pm.role
      where p.id = estimates.project_id
        and p.company_id = estimates.company_id
        and pm.user_id = (select auth.uid())
        and pm.role = 'engineer'
    )
  )
);

drop policy if exists estimates_update on public.estimates;
create policy estimates_update on public.estimates
for update to authenticated
using (
  public.has_company_role(company_id, array['owner','admin','manager']::text[])
  or (
    project_id is not null
    and exists (
      select 1
      from public.projects p
      join public.project_members pm on pm.project_id = p.id
      join public.company_members cm
        on cm.company_id = p.company_id
       and cm.user_id = pm.user_id
       and cm.role = pm.role
      where p.id = estimates.project_id
        and p.company_id = estimates.company_id
        and pm.user_id = (select auth.uid())
        and pm.role = 'engineer'
    )
  )
)
with check (
  public.has_company_role(company_id, array['owner','admin','manager']::text[])
  or (
    project_id is not null
    and exists (
      select 1
      from public.projects p
      join public.project_members pm on pm.project_id = p.id
      join public.company_members cm
        on cm.company_id = p.company_id
       and cm.user_id = pm.user_id
       and cm.role = pm.role
      where p.id = estimates.project_id
        and p.company_id = estimates.company_id
        and pm.user_id = (select auth.uid())
        and pm.role = 'engineer'
    )
  )
);
