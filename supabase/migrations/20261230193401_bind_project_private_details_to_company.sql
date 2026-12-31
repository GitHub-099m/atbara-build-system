-- A private-detail row must always belong to the same company as its project.
alter table public.projects
  add constraint projects_id_company_id_unique unique (id, company_id);

alter table public.project_private_details
  drop constraint if exists project_private_details_project_id_fkey;

alter table public.project_private_details
  add constraint project_private_details_project_company_fkey
  foreign key (project_id, company_id)
  references public.projects (id, company_id)
  on delete cascade;
