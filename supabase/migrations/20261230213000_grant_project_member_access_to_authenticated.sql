-- Table grants are required in addition to RLS policies.
revoke all on table public.project_members from anon;
grant select, insert, delete on table public.project_members to authenticated;
