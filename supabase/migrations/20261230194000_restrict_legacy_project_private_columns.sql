-- Remove row-wide reads of project rows. Authenticated users retain access to
-- operational project fields, while budget and internal notes are read only
-- through project_private_details and its manager-only RLS policy.
revoke select on table public.projects from authenticated;
revoke select (budget, notes) on table public.projects from authenticated;

grant select (
  id,
  company_id,
  name,
  description,
  location,
  status,
  currency,
  start_date,
  end_date,
  created_by,
  created_at,
  client_id,
  land_area,
  built_area,
  floors,
  building_type,
  contractor_company_id
) on table public.projects to authenticated;
