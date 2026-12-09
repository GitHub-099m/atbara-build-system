drop policy if exists ai_usage_events_finish_own on public.ai_usage_events;
create policy ai_usage_events_finish_own
on public.ai_usage_events
for update
to authenticated
using (user_id = (select auth.uid()) and status = 'started')
with check (user_id = (select auth.uid()) and status in ('succeeded', 'failed') and completed_at is not null);