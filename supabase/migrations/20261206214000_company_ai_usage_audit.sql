-- Private, content-free audit trail and atomic per-user/company AI rate limiting.
create table if not exists public.ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('openai', 'anthropic')),
  model text,
  status text not null default 'started'
    check (status in ('started', 'succeeded', 'failed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint ai_usage_events_completion_check check (
    (status = 'started' and completed_at is null)
    or (status in ('succeeded', 'failed') and completed_at is not null)
  )
);

create index if not exists ai_usage_events_company_user_created_idx
  on public.ai_usage_events (company_id, user_id, created_at desc);

alter table public.ai_usage_events enable row level security;

revoke all on table public.ai_usage_events from anon, authenticated;
grant update (status, model, completed_at) on public.ai_usage_events to authenticated;

drop policy if exists ai_usage_events_finish_own on public.ai_usage_events;
create policy ai_usage_events_finish_own
  on public.ai_usage_events
  for update
  to authenticated
  using (user_id = auth.uid() and status = 'started')
  with check (
    user_id = auth.uid()
    and status in ('succeeded', 'failed')
    and completed_at is not null
  );

create or replace function public.start_company_ai_usage(
  p_company_id uuid,
  p_provider text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_recent_count integer;
  v_event_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'AUTH_REQUIRED';
  end if;

  if p_provider is null or p_provider not in ('openai', 'anthropic') then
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
$$;

revoke all on function public.start_company_ai_usage(uuid, text) from public;
grant execute on function public.start_company_ai_usage(uuid, text) to authenticated;
