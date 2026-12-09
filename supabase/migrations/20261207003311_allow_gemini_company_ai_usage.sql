-- Restore the source migration recorded in Supabase's migration ledger.
-- This documents the already-applied Gemini provider support.
-- Do not re-run against the existing production database.

alter table public.ai_usage_events
  drop constraint if exists ai_usage_events_provider_check;

alter table public.ai_usage_events
  add constraint ai_usage_events_provider_check
  check (provider = any (array['openai'::text, 'anthropic'::text, 'gemini'::text]));

create or replace function public.start_company_ai_usage(p_company_id uuid, p_provider text)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_recent_count integer;
  v_event_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'AUTH_REQUIRED';
  end if;

  if p_provider is null or p_provider not in ('openai', 'anthropic', 'gemini') then
    raise exception using errcode = '22023', message = 'INVALID_PROVIDER';
  end if;

  if not exists (
    select 1
    from public.company_members cm
    where cm.company_id = p_company_id
      and cm.user_id = v_user_id
      and cm.role in ('owner', 'admin', 'manager', 'engineer', 'supervisor')
  ) then
    raise exception using errcode = '42501', message = 'COMPANY_ACCESS_DENIED';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':' || p_company_id::text, 0)
  );

  select count(*)::integer
    into v_recent_count
  from public.ai_usage_events e
  where e.company_id = p_company_id
    and e.user_id = v_user_id
    and e.created_at >= now() - interval '1 hour';

  if v_recent_count >= 15 then
    raise exception using errcode = 'P0001', message = 'AI_RATE_LIMIT';
  end if;

  insert into public.ai_usage_events (company_id, user_id, provider, status)
  values (p_company_id, v_user_id, p_provider, 'started')
  returning id into v_event_id;

  return v_event_id;
end;
$function$;
