create or replace function public.prevent_ai_usage_event_identity_changes()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.id is distinct from old.id
     or new.company_id is distinct from old.company_id
     or new.user_id is distinct from old.user_id
     or new.provider is distinct from old.provider
     or new.created_at is distinct from old.created_at then
    raise exception using
      errcode = '42501',
      message = 'AI_USAGE_EVENT_IDENTITY_IMMUTABLE';
  end if;

  if old.status <> 'started'
     or new.status not in ('succeeded', 'failed')
     or new.completed_at is null then
    raise exception using
      errcode = '42501',
      message = 'AI_USAGE_EVENT_INVALID_TRANSITION';
  end if;

  return new;
end;
$function$;

drop trigger if exists ai_usage_event_identity_immutable
  on public.ai_usage_events;

create trigger ai_usage_event_identity_immutable
before update on public.ai_usage_events
for each row
execute function public.prevent_ai_usage_event_identity_changes();
