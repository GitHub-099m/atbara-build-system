# Cloudflare Workers deployment

This repository is a pnpm monorepo. Deploy the Next.js app in `apps/web` with the OpenNext Cloudflare adapter using **Workers Builds**, not Cloudflare Pages.

## Workers Builds settings

- Git repository: `GitHub-099m/atbara-build-system`
- Production branch: `main`
- Root directory: `/` (repository root)
- Build command: `pnpm --filter web exec opennextjs-cloudflare build`
- Deploy command: `pnpm --filter web exec opennextjs-cloudflare deploy`
- Preview command: `pnpm --filter web exec opennextjs-cloudflare preview`
- Worker name: `atbara-build-system` (must match `apps/web/wrangler.jsonc`)

The build command compiles the app for Workers; the deploy command publishes the generated Worker. Do not use `pnpm --filter web deploy` as the deploy command when a separate Build command is configured: that package script runs another build and would duplicate the work.

## Environment configuration

Configure values in two separate places because build-time variables are not automatically available to the deployed Worker at runtime.

### 1. Workers Builds → Settings → Build → Build variables and secrets

Required build variables:

- `NEXT_PUBLIC_SUPABASE_URL` — the Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — the Supabase anon/publishable key (never the service-role key).

These are needed during Next.js compilation because they use the `NEXT_PUBLIC_` prefix.

### 2. Worker → Settings → Variables and Secrets (runtime)

Add these as plain-text variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_SITE_URL` — optional; set to the production site URL for invitation links.

Add AI provider keys only as encrypted **Secrets** when that provider is enabled:

- `GEMINI_API_KEY`
- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`

The AI keys are optional. Do not commit real values to GitHub, and do not use a Supabase service-role key in the web Worker. The application uses the public Supabase key and relies on user authentication and database RLS.

## Free plan notes

Cloudflare Workers Free currently includes 100,000 requests per day and 10 ms CPU time per invocation. Static asset requests are free, but dynamic server-rendered requests consume Worker requests and CPU. Monitor Worker analytics and Supabase usage after launch; do not assume unlimited traffic or unlimited AI-provider usage.

## First production verification

After the first deployment, verify:

1. The `workers.dev` URL opens over HTTPS.
2. Login, logout, and password recovery work.
3. Projects and clients load for an authorized account.
4. Project/client editing and execution forms save successfully.
5. Engineering estimate actions work and AI features report a clear configuration error if no provider secret was added.
6. Worker logs show no missing environment variables or runtime exceptions.

Keep the existing Netlify site untouched until the Cloudflare deployment passes these checks.
