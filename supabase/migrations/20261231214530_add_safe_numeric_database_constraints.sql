-- Keep direct database writes within the same numeric limits as server actions.
-- These constraints complement RPC validation and protect other authorized write paths.
alter table public.project_task_bids
  add constraint project_task_bids_amount_safe_check
  check (amount <= 9007199254740991);

alter table public.project_task_bids
  add constraint project_task_bids_duration_limit_check
  check (duration_days <= 36500);

alter table public.project_financial_entries
  add constraint project_financial_entries_amount_safe_check
  check (amount <= 9007199254740991);
