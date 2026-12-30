-- Reject a missing currency even when the RPC is called directly.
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
    select 1 from public.clients c where c.id = p_client_id and c.company_id = p_company_id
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
    land_area, built_area, floors, building_type, location, notes, status, created_by
  ) values (
    p_company_id, btrim(p_name), p_client_id, p_contractor_company_id, p_budget, p_currency,
    nullif(p_land_area, 0), nullif(p_built_area, 0), nullif(p_floors, 0),
    nullif(btrim(coalesce(p_building_type, '')), ''),
    nullif(btrim(coalesce(p_location, '')), ''),
    nullif(btrim(coalesce(p_notes, '')), ''),
    'draft', v_user_id
  ) returning id into v_project_id;
  insert into public.project_private_details (project_id, company_id, budget, notes)
  values (v_project_id, p_company_id, p_budget, nullif(btrim(coalesce(p_notes, '')), ''));
  return v_project_id;
end;
$function$;
