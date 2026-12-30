-- Keep financial entries scoped to the same company as their project.
-- Fixes a tautological project-company predicate in the previous INSERT policy.

drop policy if exists project_financial_entries_insert on public.project_financial_entries;
create policy project_financial_entries_insert
on public.project_financial_entries
for insert to authenticated
with check (
  created_by = (select auth.uid())
  and public.has_company_role(company_id, array['owner','admin','manager']::text[])
  and exists (
    select 1 from public.projects as pr
    where pr.id = project_financial_entries.project_id
      and pr.company_id = project_financial_entries.company_id
  )
);

drop policy if exists project_financial_entries_update on public.project_financial_entries;
create policy project_financial_entries_update
on public.project_financial_entries
for update to authenticated
using (
  public.has_company_role(company_id, array['owner','admin','manager']::text[])
  and exists (
    select 1 from public.projects as pr
    where pr.id = project_financial_entries.project_id
      and pr.company_id = project_financial_entries.company_id
  )
)
with check (
  public.has_company_role(company_id, array['owner','admin','manager']::text[])
  and exists (
    select 1 from public.projects as pr
    where pr.id = project_financial_entries.project_id
      and pr.company_id = project_financial_entries.company_id
  )
);

drop policy if exists project_financial_entries_delete on public.project_financial_entries;
create policy project_financial_entries_delete
on public.project_financial_entries
for delete to authenticated
using (
  public.has_company_role(company_id, array['owner','admin']::text[])
  and exists (
    select 1 from public.projects as pr
    where pr.id = project_financial_entries.project_id
      and pr.company_id = project_financial_entries.company_id
  )
);
