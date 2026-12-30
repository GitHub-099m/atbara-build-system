-- Keep internal project budget and engineering notes in a separately protected row.
create table if not exists public.project_private_details (
  project_id uuid primary key references public.projects(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  budget numeric not null default 0 check (budget >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint project_private_details_project_company_unique unique (project_id, company_id)
);

insert into public.project_private_details (project_id, company_id, budget, notes)
select p.id, p.company_id, coalesce(p.budget, 0), p.notes
from public.projects p
on conflict (project_id) do update
set company_id = excluded.company_id,
    budget = excluded.budget,
    notes = excluded.notes,
    updated_at = now();

alter table public.project_private_details enable row level security;

drop policy if exists project_private_details_select on public.project_private_details;
create policy project_private_details_select
on public.project_private_details
for select to authenticated
using (public.has_company_role(company_id, array['owner','admin','manager']::text[]));

drop policy if exists project_private_details_insert on public.project_private_details;
create policy project_private_details_insert
on public.project_private_details
for insert to authenticated
with check (public.has_company_role(company_id, array['owner','admin','manager']::text[]));

drop policy if exists project_private_details_update on public.project_private_details;
create policy project_private_details_update
on public.project_private_details
for update to authenticated
using (public.has_company_role(company_id, array['owner','admin','manager']::text[]))
with check (public.has_company_role(company_id, array['owner','admin','manager']::text[]));

drop policy if exists project_private_details_delete on public.project_private_details;
create policy project_private_details_delete
on public.project_private_details
for delete to authenticated
using (public.has_company_role(company_id, array['owner','admin']::text[]));

grant select, insert, update on public.project_private_details to authenticated;
grant delete on public.project_private_details to authenticated;

create or replace function public.create_project_with_private_details(
  p_company_id uuid,
  p_name text,
  p_client_id uuid default null,
  p_contractor_company_id uuid default null,
  p_budget numeric default 0,
  p_currency text default 'SDG',
  p_land_area numeric default null,
  p_built_area numeric default null,
  p_floors integer default null,
  p_building_type text default null,
  p_location text default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_project_id uuid;
begin
  if v_user_id is null then
    raise exception 'يجب تسجيل الدخول أولاً';
  end if;

  if p_company_id is null
     or not public.has_company_role(p_company_id, array['owner','admin','manager']::text[]) then
    raise exception 'إنشاء المشاريع متاح لمالك الشركة والمديرين المخوّلين فقط';
  end if;

  if p_name is null or length(btrim(p_name)) < 2 or length(p_name) > 160
     or p_budget is null or p_budget < 0
     or p_currency is null or p_currency not in ('SDG','USD','SAR')
     or (p_land_area is not null and p_land_area < 0)
     or (p_built_area is not null and p_built_area < 0)
     or (p_floors is not null and p_floors < 0)
     or (p_notes is not null and length(p_notes) > 5000)
     or (p_location is not null and length(p_location) > 500) then
    raise exception 'بيانات المشروع غير صحيحة';
  end if;

  if p_client_id is not null and not exists (
    select 1 from public.clients c
    where c.id = p_client_id and c.company_id = p_company_id
  ) then
    raise exception 'العميل غير تابع لهذه الشركة';
  end if;

  if p_contractor_company_id is not null and not exists (
    select 1 from public.company_members cm
    where cm.company_id = p_contractor_company_id and cm.user_id = v_user_id
  ) then
    raise exception 'الشركة المنفذة غير متاحة لحسابك';
  end if;

  insert into public.projects (
    company_id, name, client_id, contractor_company_id, budget, currency,
    land_area, built_area, floors, building_type, location, notes,
    status, created_by
  )
  values (
    p_company_id, btrim(p_name), p_client_id, p_contractor_company_id, p_budget, p_currency,
    nullif(p_land_area, 0), nullif(p_built_area, 0), nullif(p_floors, 0),
    nullif(btrim(coalesce(p_building_type, '')), ''),
    nullif(btrim(coalesce(p_location, '')), ''),
    nullif(btrim(coalesce(p_notes, '')), ''),
    'draft', v_user_id
  )
  returning id into v_project_id;

  insert into public.project_private_details (project_id, company_id, budget, notes)
  values (v_project_id, p_company_id, p_budget, nullif(btrim(coalesce(p_notes, '')), ''));

  return v_project_id;
end;
$function$;

revoke all on function public.create_project_with_private_details(
  uuid,text,uuid,uuid,numeric,text,numeric,numeric,integer,text,text,text
) from public, anon;
grant execute on function public.create_project_with_private_details(
  uuid,text,uuid,uuid,numeric,text,numeric,numeric,integer,text,text,text
) to authenticated;
