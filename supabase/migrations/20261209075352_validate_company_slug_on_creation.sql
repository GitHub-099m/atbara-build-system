create or replace function public.create_company_with_owner(p_name text, p_slug text default null)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_company_id uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_slug text := nullif(lower(btrim(coalesce(p_slug, ''))), '');
begin
  if v_user_id is null then
    raise exception 'يجب تسجيل الدخول أولاً';
  end if;

  if length(v_name) < 2 or length(v_name) > 160 then
    raise exception 'اسم الشركة يجب أن يكون بين حرفين و160 حرفاً';
  end if;

  if v_slug is not null and (
    length(v_slug) > 80
    or v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ) then
    raise exception 'معرّف الشركة يجب أن يحتوي على أحرف إنجليزية صغيرة وأرقام وشرطات بين الكلمات فقط';
  end if;

  insert into public.companies(name, slug, created_by)
  values (v_name, v_slug, v_user_id)
  returning id into v_company_id;

  insert into public.company_members(company_id, user_id, role)
  values (v_company_id, v_user_id, 'owner');

  return v_company_id;
end;
$function$;

revoke all on function public.create_company_with_owner(text,text) from public, anon;
grant execute on function public.create_company_with_owner(text,text) to authenticated;
