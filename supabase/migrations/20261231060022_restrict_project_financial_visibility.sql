-- Restrict project financial records to company management roles only.
-- Engineers and supervisors can access assigned project engineering/execution data,
-- but must not read private financial entries through the Data API.
create or replace function public.can_access_project_financials(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.projects p
    where p.id = p_project_id
      and public.has_company_role(
        p.company_id,
        array['owner','admin','manager']::text[]
      )
  );
$function$;
