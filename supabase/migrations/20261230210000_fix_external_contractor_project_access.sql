-- Keep external contractor access independent from membership in the project owner company.
-- Contractors gain read access only through an accepted project contractor record.
create or replace function public.can_access_project(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.projects p where p.id = p_project_id and (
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
      or exists (
        select 1 from public.project_contractors pc
        join public.company_members contractor_member
          on contractor_member.company_id = pc.contractor_company_id
         and contractor_member.user_id = (select auth.uid())
        where pc.project_id = p.id and pc.status = 'accepted'
      )
    )
  );
$$;