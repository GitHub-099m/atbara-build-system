-- Secure company, client, engineer and contractor access to project data.
-- Existing project and client rows are preserved; assignments are explicit.

alter table public.clients
  add column if not exists user_id uuid references auth.users(id) on delete set null;

create unique index if not exists clients_company_user_unique
  on public.clients(company_id, user_id)
  where user_id is not null;

alter table public.company_invitations
  add column if not exists client_id uuid references public.clients(id) on delete set null;

create table if not exists public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('engineer','supervisor')),
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (project_id, user_id)
);
alter table public.project_members enable row level security;

create or replace function public.can_access_project(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.projects p
    join public.company_members cm
      on cm.company_id = p.company_id and cm.user_id = (select auth.uid())
    where p.id = p_project_id and (
      cm.role in ('owner','admin','manager')
      or exists (select 1 from public.project_members pm
        where pm.project_id = p.id and pm.user_id = (select auth.uid()))
      or (cm.role = 'client' and exists (
        select 1 from public.clients c where c.id = p.client_id
          and c.company_id = p.company_id and c.user_id = (select auth.uid())
      ))
      or (cm.role = 'contractor' and exists (
        select 1 from public.project_contractors pc
        join public.company_members contractor_member
          on contractor_member.company_id = pc.contractor_company_id
         and contractor_member.user_id = (select auth.uid())
        where pc.project_id = p.id and pc.contractor_company_id = cm.company_id
          and pc.status = 'accepted'
      ))
    )
  );
$$;

create or replace function public.can_access_project_financials(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.projects p where p.id = p_project_id and (
      public.has_company_role(p.company_id, array['owner','admin','manager']::text[])
      or (public.has_company_role(p.company_id, array['engineer','supervisor']::text[])
        and exists (select 1 from public.project_members pm
          where pm.project_id = p.id and pm.user_id = (select auth.uid())))
    )
  );
$$;

create or replace function public.create_company_invitation(
  p_company_id uuid, p_email text, p_role text, p_client_id uuid default null
)
returns table(invitation_id uuid, invitation_token uuid, invitation_expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $function$
declare
  v_email text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_email, '')));
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول'; end if;
  if p_company_id is null or not public.has_company_role(p_company_id, array['owner','admin']::text[]) then
    raise exception 'لا تملك صلاحية دعوة أعضاء لهذه الشركة';
  end if;
  if pg_catalog.length(v_email) > 254 or v_email !~ '^[a-z0-9._%+-]+@[a-z0-9-]+([.][a-z0-9-]+)*[.][a-z]{2,}$' then
    raise exception 'البريد الإلكتروني غير صحيح';
  end if;
  if p_role is null or p_role not in ('admin','manager','engineer','supervisor','client','contractor') then
    raise exception 'الدور المحدد غير صالح';
  end if;
  if p_role = 'client' then
    if p_client_id is null or not exists (
      select 1 from public.clients c where c.id = p_client_id and c.company_id = p_company_id
        and (c.email is null or pg_catalog.lower(pg_catalog.btrim(c.email)) = v_email)
        and c.user_id is null
    ) then raise exception 'اختر سجل العميل المطابق للبريد قبل إرسال الدعوة'; end if;
  elsif p_client_id is not null then raise exception 'ربط سجل العميل مسموح فقط لدور العميل';
  end if;
  if exists (select 1 from public.company_members m join auth.users u on u.id = m.user_id
    where m.company_id = p_company_id and pg_catalog.lower(u.email) = v_email) then
    raise exception 'هذا المستخدم عضو بالفعل';
  end if;
  update public.company_invitations i set status = 'expired'
    where i.company_id = p_company_id and pg_catalog.lower(i.email) = v_email
      and i.status = 'pending' and i.expires_at <= pg_catalog.now();
  begin
    return query insert into public.company_invitations(company_id,email,role,invited_by,client_id)
      values (p_company_id,v_email,p_role,auth.uid(),p_client_id)
      returning id,token,expires_at;
  exception when unique_violation then
    raise exception 'توجد دعوة معلقة بالفعل لهذا البريد في الشركة';
  end;
end;
$function$;

drop function if exists public.create_company_invitation(uuid,text,text);
revoke all on function public.create_company_invitation(uuid,text,text,uuid) from public, anon;
grant execute on function public.create_company_invitation(uuid,text,text,uuid) to authenticated;

create or replace function public.accept_company_invitation(p_token uuid)
returns uuid language plpgsql security definer set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_email text;
  v_inv public.company_invitations%rowtype;
  v_member_id uuid;
begin
  if v_user is null then raise exception 'سجل الدخول بالحساب المدعو أولاً'; end if;
  select pg_catalog.lower(u.email) into v_email from auth.users u where u.id = v_user;
  select * into v_inv from public.company_invitations where token = p_token for update;
  if not found then raise exception 'رابط الدعوة غير صالح'; end if;
  if v_inv.status <> 'pending' or v_inv.expires_at < pg_catalog.now() then
    raise exception 'انتهت صلاحية الدعوة أو تم إلغاؤها';
  end if;
  if pg_catalog.lower(v_inv.email) <> coalesce(v_email, '') then
    raise exception 'يجب تسجيل الدخول بالبريد الإلكتروني الذي استلم الدعوة';
  end if;
  if v_inv.role = 'client' then
    update public.clients set user_id = v_user
      where id = v_inv.client_id and company_id = v_inv.company_id and user_id is null;
    if not found then raise exception 'سجل العميل غير متاح للربط أو تم ربطه بحساب آخر'; end if;
  elsif v_inv.client_id is not null then raise exception 'بيانات دعوة العميل غير متوافقة';
  end if;
  insert into public.company_members(company_id,user_id,role)
    values (v_inv.company_id,v_user,v_inv.role)
    on conflict (company_id,user_id) do nothing returning id into v_member_id;
  if v_member_id is null then raise exception 'أنت عضو بالفعل في هذه الشركة؛ لم يتم تغيير دورك'; end if;
  update public.company_invitations set status = 'accepted',accepted_at = pg_catalog.now() where id = v_inv.id;
  return v_inv.company_id;
end;
$function$;

drop policy if exists clients_select on public.clients;
create policy clients_select on public.clients for select to authenticated using (
  public.has_company_role(company_id,array['owner','admin','manager']::text[])
  or user_id = (select auth.uid())
  or exists (select 1 from public.projects p where p.client_id = clients.id and public.can_access_project(p.id))
);

drop policy if exists projects_select on public.projects;
create policy projects_select on public.projects for select to authenticated using (public.can_access_project(id));

drop policy if exists estimates_select on public.estimates;
create policy estimates_select on public.estimates for select to authenticated using (
  (project_id is not null and public.can_access_project(project_id))
  or (project_id is null and public.has_company_role(company_id,array['owner','admin','manager','engineer']::text[]))
);

drop policy if exists project_financial_entries_select on public.project_financial_entries;
create policy project_financial_entries_select on public.project_financial_entries for select to authenticated using (
  public.can_access_project_financials(project_id)
  and company_id = (select p.company_id from public.projects p where p.id = project_financial_entries.project_id)
);

drop policy if exists execution_stages_select on public.project_stages;
create policy execution_stages_select on public.project_stages for select to authenticated using (public.can_access_project(project_id));

drop policy if exists project_tasks_select on public.project_tasks;
create policy project_tasks_select on public.project_tasks for select to authenticated using (public.can_access_project(project_id));

drop policy if exists project_contractors_select on public.project_contractors;
create policy project_contractors_select on public.project_contractors for select to authenticated using (
  public.can_access_project(project_id)
  or exists (select 1 from public.company_members cm
    where cm.company_id = project_contractors.contractor_company_id
      and cm.user_id = (select auth.uid()) and project_contractors.status = 'accepted')
);

create policy project_members_select on public.project_members for select to authenticated using (
  public.has_company_role((select p.company_id from public.projects p where p.id = project_members.project_id),array['owner','admin','manager']::text[])
  or user_id = (select auth.uid())
);
create policy project_members_insert on public.project_members for insert to authenticated with check (
  assigned_by = (select auth.uid())
  and public.has_company_role((select p.company_id from public.projects p where p.id = project_members.project_id),array['owner','admin','manager']::text[])
  and exists (select 1 from public.projects p join public.company_members cm on cm.company_id = p.company_id
    where p.id = project_members.project_id and cm.user_id = project_members.user_id and cm.role = project_members.role)
);
create policy project_members_delete on public.project_members for delete to authenticated using (
  public.has_company_role((select p.company_id from public.projects p where p.id = project_members.project_id),array['owner','admin','manager']::text[])
);

revoke all on function public.can_access_project(uuid) from public, anon;
grant execute on function public.can_access_project(uuid) to authenticated;
revoke all on function public.can_access_project_financials(uuid) from public, anon;
grant execute on function public.can_access_project_financials(uuid) to authenticated;
