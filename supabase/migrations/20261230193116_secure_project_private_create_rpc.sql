-- The RPC is narrowly scoped, checks auth.uid() and the caller's company role,
-- and uses a fixed empty search_path with fully qualified object names.
alter function public.create_project_with_private_details(
  uuid,text,uuid,uuid,numeric,text,numeric,numeric,integer,text,text,text
) security definer;
