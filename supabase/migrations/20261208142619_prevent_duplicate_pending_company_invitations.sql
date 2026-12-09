-- Prevent multiple active invitations for the same email within one company.
-- Expired pending invitations are marked expired before a replacement is created.
create unique index company_invitations_one_pending_per_email
  on public.company_invitations (company_id, lower(email))
  where status = 'pending';

create or replace function public.create_company_invitation(
  p_company_id uuid,
  p_email text,
  p_role text
)
returns table(
  invitation_id uuid,
  invitation_token uuid,
  invitation_expires_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_email text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_email, '')));
begin
  if auth.uid() is null then
    raise exception 'يجب تسجيل الدخول';
  end if;

  if p_company_id is null
     or not public.has_company_role(p_company_id, array['owner','admin']::text[]) then
    raise exception 'لا تملك صلاحية دعوة أعضاء لهذه الشركة';
  end if;

  if pg_catalog.length(v_email) > 254
     or v_email !~ '^[a-z0-9._%+-]+@[a-z0-9-]+([.][a-z0-9-]+)*[.][a-z]{2,}$' then
    raise exception 'البريد الإلكتروني غير صحيح';
  end if;

  if p_role is null
     or p_role not in ('admin','manager','engineer','supervisor','client','contractor') then
    raise exception 'الدور المحدد غير صالح';
  end if;

  if exists (
    select 1
    from public.company_members as m
    join auth.users as u on u.id = m.user_id
    where m.company_id = p_company_id
      and pg_catalog.lower(u.email) = v_email
  ) then
    raise exception 'هذا المستخدم عضو بالفعل';
  end if;

  update public.company_invitations as i
  set status = 'expired'
  where i.company_id = p_company_id
    and pg_catalog.lower(i.email) = v_email
    and i.status = 'pending'
    and i.expires_at <= pg_catalog.now();

  begin
    return query
    insert into public.company_invitations(company_id, email, role, invited_by)
    values (p_company_id, v_email, p_role, auth.uid())
    returning id, token, expires_at;
  exception
    when unique_violation then
      raise exception 'توجد دعوة معلقة بالفعل لهذا البريد في الشركة';
  end;
end;
$function$;

revoke all on function public.create_company_invitation(uuid,text,text) from public, anon;
grant execute on function public.create_company_invitation(uuid,text,text) to authenticated;
