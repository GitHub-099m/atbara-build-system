# Supabase database drift and security audit — 2026-12-08

## Scope
Inspection of the live Supabase project, local migration inventory, GitHub migration history, and Supabase security advisors. Two reviewed hardening migrations were applied to the live database and preserved locally. No project data rows were modified and no GitHub push was performed.

## Live database
- Project: `slsmzedxtjpeuouokrxo`
- Public tables: 14; RLS is enabled on all 14.
- Live migration ledger: 68 entries; latest version: `20261209100946` (verified 2026-12-09).
- The schema supports multi-company project management, estimates, execution stages/tasks, contractor bidding, financial entries, company invitations/membership, AI usage auditing, and the bridge queue.
- The live `ai_usage_events.provider` constraint accepts `openai`, `anthropic`, and `gemini`.

## Live security controls verified
- All 14 public tables have RLS enabled.
- `atbara_bridge_commands` has no client policies; operational access is through `service_role`. This is intentional for the private bridge queue.
- The 16 SECURITY DEFINER RPCs reported by the advisor grant no EXECUTE to `anon`; they are callable by `authenticated` and remain subject to individual authorization checks.
- Sensitive payment and AI functions use an empty `search_path`.
- Contractor-payment validation serializes reassignment locks in stable UUID order and checks the awarded bid, project, contractor, currency, and remaining amount.
- Awarded bids with recorded payments are protected against unsafe changes.
- Authenticated table privileges are narrow; writes are routed through policies or controlled functions.

## Security hardening applied

### 1. Trigger helper search paths
Migration `20261208100911_harden_stage_progress_trigger_search_paths` was applied successfully.
- Updated `public.recalculate_project_stage_progress(uuid, uuid)` and `public.refresh_stage_progress_after_task_membership_change()` to use `SET search_path = ''`.
- Kept table/function references schema-qualified.
- Explicitly revoked EXECUTE from `public`, `anon`, and `authenticated` for both trigger-only helpers.
- Verified both functions now have empty search paths, no anon/authenticated EXECUTE, and remain owned by postgres.
- Their existing project_tasks insert/delete/move triggers remain attached.

### 2. Company invitation email validation
Migration `20261208101146_fix_company_invitation_email_domain_regex` was applied successfully.
- The previous email-domain regex contained a doubled backslash before the dot. A direct regex check showed that a normal address such as `engineer@example.com` failed that expression.
- Replaced the escaped dot with the character class `[.]`, avoiding SQL string escaping ambiguity.
- Preserved the owner/admin authorization check, role allowlist, duplicate-membership check, and invitation insert behavior.
- Verified the live function uses an empty search path, `anon` cannot execute it, and `authenticated` retains its intended EXECUTE grant.
- Verified the corrected expression accepts a normal email and a subdomain address and rejects a missing top-level domain. This was a regex-level test, not a live invitation sent to a real user.

### 3. Direct contractor-task payments
Migration `20261209090723_support_direct_contractor_task_payments` was applied successfully.
- Supports recording contractor payments against either an accepted bid or a directly awarded subcontractor task.
- Enforces exactly one payment reference, matching project/company/currency, and a positive task budget.
- Rejects direct-task payments when an accepted bid exists for the task.
- The database trigger validates the relationship and prevents payments exceeding the approved amount.

### 4. Private bridge command allowlist
Migration `20261209100946_allow_reviewed_agent_file_list_and_batch_push_commands` was applied successfully.
- Adds `ATBARA:FILE_LIST` and `ATBARA:GIT_COMMIT_PUSH_BATCH` to the private bridge command constraint.
- The local agent batch-push handler separately requires explicit approval, an exact allowlist of paths, the `main` branch, the expected GitHub remote, no pre-staged files, and a clean staged-file match before commit/push.
- The local agent allowlist was updated to include this migration file; the running agent restarted successfully after the update.

## Advisor findings
- One INFO finding: RLS enabled with no policy on `atbara_bridge_commands`; expected and intentional for the private bridge queue.
- Sixteen WARN findings: authenticated users can execute SECURITY DEFINER RPCs. Checked ACLs show no anon execution. These are application RPC entry points, not automatically vulnerabilities; keep reviewing their authorization logic and do not grant anon access.
- One WARN finding: Supabase Auth leaked-password protection is disabled. Enable it in Supabase Dashboard → Authentication → Security / Password settings.

## Local migration inventory and drift
- Legacy `0001_initial_schema.sql` has been moved to `supabase/legacy/`; it describes an older schema and must not be replayed.
- Local files `20261206183100` and `20261207001000` contain older SECURITY DEFINER definitions with non-empty search paths; do not replay them as-is.
- `20261206214000` is stale relative to Gemini support.
- `20261207023000` is stale relative to the live dual-lock contractor-payment reassignment protection.
- The live ledger includes many migrations absent from the local folder. GitHub's migration-path commit history contains only the initial migration commit and the later company/engineering update; it does not contain the complete SQL history for the live database.
- Supabase assigned the two applied migration versions `20261208100911` and `20261208101146`. Matching SQL files are preserved under those exact versioned names. Earlier draft filenames `20261208100800` and `20261208101200` are intentionally empty placeholders, so a future CLI push will not replay duplicate DDL.

## Safe next steps
1. Preserve the live database; do not replay stale migrations, run a broad `supabase db push`, or edit the migration ledger manually.
2. Recover missing migration SQL from trusted backups/source control where possible, or create a reviewed schema snapshot from the live database with supported Supabase tooling.
3. Reconcile the complete local migration history with the live ledger before any bulk migration operation.
4. Keep the legacy schema archived and keep the bridge queue inaccessible to anon/authenticated clients.
5. Enable leaked-password protection in Supabase Auth settings.
6. Run a production build after application-code changes; the latest reported build completed successfully.

## Verification status
- Production build: successful in the previous run; TypeScript and static generation completed.
- Database: the reviewed hardening, direct-payment, and bridge-command migrations are applied.
- Data rows: not modified by the audit or migration review.
- GitHub: no new push performed.
