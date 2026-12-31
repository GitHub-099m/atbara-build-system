-- Restrict external contractor project visibility to operational contractor roles.
-- Project staff and the explicitly linked client retain their existing access.

create or replace function public.can_access_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1
    from public.projects p
    where p.id = p_project_id
      and (
        public.has_company_role(p.company_id, array['owner','admin','manager']::text[])
        or exists (
          select 1
          from public.project_members pm
          join public.company_members cm
            on cm.company_id = p.company_id
           and cm.user_id = pm.user_id
           and cm.role = pm.role
          where pm.project_id = p.id
            and pm.user_id = (select auth.uid())
        )
        or exists (
          select 1
          from public.company_members cm
          join public.clients c
            on c.company_id = cm.company_id
           and c.user_id = cm.user_id
          where cm.company_id = p.company_id
            and cm.user_id = (select auth.uid())
            and cm.role = 'client'
            and c.id = p.client_id
        )
        or exists (
          select 1
          from public.project_contractors pc
          join public.company_members contractor_member
            on contractor_member.company_id = pc.contractor_company_id
           and contractor_member.user_id = (select auth.uid())
           and contractor_member.role in ('owner','admin','manager','contractor')
          where pc.project_id = p.id
            and pc.status = 'accepted'
        )
      )
  );
$function$;

drop policy if exists project_contractors_select on public.project_contractors;
create policy project_contractors_select on public.project_contractors
for select to authenticated
using (
  public.can_access_project(project_id)
  or exists (
    select 1
    from public.company_members cm
    where cm.company_id = project_contractors.contractor_company_id
      and cm.user_id = (select auth.uid())
      and cm.role in ('owner','admin','manager','contractor')
      and project_contractors.status = 'accepted'
  )
);
