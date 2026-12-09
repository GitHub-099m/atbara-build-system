-- Remove duplicate CHECK constraints on project_task_bids.
-- The retained *_check constraints enforce the exact same predicates.
alter table public.project_task_bids
  drop constraint if exists project_task_bids_amount_positive,
  drop constraint if exists project_task_bids_currency_allowed,
  drop constraint if exists project_task_bids_duration_positive,
  drop constraint if exists project_task_bids_notes_length,
  drop constraint if exists project_task_bids_status_allowed;
