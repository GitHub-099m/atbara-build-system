-- The RPC relies on normal table grants and RLS policies; it does not need elevated privileges.
alter function public.create_project_with_private_details(
  uuid,text,uuid,uuid,numeric,text,numeric,numeric,integer,text,text,text
) security invoker;
