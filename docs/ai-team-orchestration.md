# Atbara Build System — AI Team Orchestration

## Goal
Add a server-side, multi-provider assistant to Atbara Build System without exposing provider credentials to browsers or granting models direct production access.

## Roles
- **Coordinator (application server):** validates the signed-in user's access, builds a bounded context, chooses the task workflow, and records an audit event.
- **ChatGPT/OpenAI provider:** planning, requirements analysis, structured engineering explanations, and review.
- **Claude/Anthropic provider:** independent code/design review and implementation suggestions.
- **Human reviewer:** approves consequential engineering, financial, database, or deployment actions.
- **Termux Agent:** optional local executor for explicitly allowlisted repository tasks; never accepts arbitrary shell text.

## Proposed request lifecycle
1. Authenticate the user with Supabase Auth on the server.
2. Verify company membership and role before loading project context.
3. Create an AI task record with company_id, actor_id, task_type, status, and a redacted input summary.
4. Send only minimum required context to the selected provider. Never send service-role keys, bridge tokens, passwords, or full environment files.
5. Validate provider output against a task-specific schema and size limit.
6. For dual review, obtain independent responses from both providers, then reconcile conflicts and mark unresolved issues.
7. Return a proposal, not an automatic mutation. Require explicit user confirmation before writing project data, editing repository files, running migrations, committing, or deploying.
8. Persist provider/model identifiers, task status, timestamps, and a redacted audit summary. Do not persist secrets or unnecessary personal data.

## Provider configuration
Server-only environment variables:
- OPENAI_API_KEY
- ANTHROPIC_API_KEY
- AI_DEFAULT_PROVIDER (optional)
- AI_REQUEST_TIMEOUT_MS (bounded server timeout)

Keys must not use NEXT_PUBLIC_ prefixes. Provider calls must be made only from server-side modules. If a provider key is absent, show a clear unavailable state rather than silently falling back to a browser call.

## Safety boundaries
- No arbitrary shell execution from model output.
- No model-controlled SQL or direct service-role database access.
- No automatic file deletion, Git push, production migration, or deployment.
- Engineering calculations remain deterministic in packages/engineering; AI may explain or review them but must not replace the calculation engine.
- Treat repository contents, user uploads, and provider responses as untrusted input.
- Apply request size limits, timeouts, rate limits, and per-company authorization.
- Redact secrets and sensitive project/client data before provider calls.

## Delivery sequence
1. Confirm the current local app structure and existing Supabase Auth helpers.
2. Add a server-only provider adapter with typed OpenAI and Anthropic requests.
3. Add an authenticated API route with role/company checks and strict input/output schemas.
4. Add an AI workspace UI that displays provider, status, response, and review differences.
5. Add task/audit persistence through a reviewed Supabase migration.
6. Add an approval-gated Termux/GitHub workflow only after application authorization and audit trail are tested.

## Current bridge status
The Supabase Termux bridge has successfully completed PING and read-only Git status tasks. Keep the agent restricted to the existing allowlisted commands. The older GitHub issue-comment bridge is a separate mechanism and must not run concurrently as a second executor.

## Initial acceptance criteria
- No provider key is present in client bundles or NEXT_PUBLIC variables.
- Unauthenticated users cannot invoke the AI route.
- Company A cannot retrieve Company B's project context.
- Missing provider keys produce a safe, actionable error.
- Both provider adapters enforce timeout and bounded response size.
- AI output cannot directly execute a command, SQL statement, file write, commit, or deployment.
- Engineering calculations continue to use deterministic application code.
