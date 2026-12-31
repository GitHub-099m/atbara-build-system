drop trigger if exists ai_usage_event_identity_immutable on public.ai_usage_events;
drop function if exists public.prevent_ai_usage_event_identity_changes();
