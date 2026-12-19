# Revenue OS production-readiness audit (19 December 2026)

Audited commit: `f0ea9f0c0cb1766a2906f8470d94a2a4caeb299b` (main). Source reviewed against `replit.md`, `server.cjs`, `vite.config.ts`, Supabase SQL, and React pages.

## Product purpose
OpsHelm / Revenue OS is intended to manage multi-brand campaigns, lead intake/scoring, human review, outreach, Day 3/7 follow-ups, pipelines, analytics, templates, and team/VA workspaces. It integrates Supabase, PostgreSQL, Resend, WhatsApp, and Paystack. This is not yet independently verified end-to-end.

## Launch blockers confirmed by source inspection

1. **Unrestricted cross-user access**: `supabase/full_schema.sql` creates `auth_all_*` policies with `USING (true) WITH CHECK (true)` for core business data. The existing migration also has broad authenticated policies. Do not accept new customer data until workspace-scoped RLS policies replace these.
2. **Unauthenticated server endpoints**: `server.cjs` and dev-only `vite.config.ts` routes trust caller-provided workspace IDs, lead IDs and user IDs. Team membership, invitations, assignments, settings and email sending require verified Supabase JWT and server-authorized membership/roles. The frontend's `useTeamRole` is only a UI hint and defaults to admin when no member record is returned.
3. **API credentials are readable by the browser**: `src/pages/Settings.tsx` writes Resend and WhatsApp tokens into Supabase `user_metadata`; `DailyBriefing.tsx` reads the Resend key and sends it to `/api/send-email-outreach`. Replace with server-side encrypted credentials; never return secret values in API responses or bundles. Rotate any real keys exposed to clients.
4. **Split persistence**: frontend records use Supabase; server routes use `process.env.DATABASE_URL` with local PostgreSQL. The uploaded `.env` contains only Supabase client settings. `initLocalTables()` does not provision `app_settings`, `inbound_dm_prompts`, or `lead_source_types` (and the server also queries `follow_up_schedules` in local PG although it appears in Supabase SQL). Some features fail without a separate correctly migrated DB.
5. **Scheduler durability**: `/tmp/opshelm_schedule.json` is ephemeral and not suitable for reliable scheduled outreach. Move to durable database-backed jobs with idempotency and retries.
6. **Payments not authoritative**: `/api/paystack/initialize` trusts client-provided `amount_kobo`. The verification endpoint returns the gateway result, but no server-enforced subscription entitlement flow is demonstrated. Map plan IDs to server-controlled pricing and verify successful charge, amount/currency, reference, and account ownership before granting access.
7. **External network exposure**: `/api/scrape-website` fetches caller-supplied URLs and follows redirects without IP/host restrictions (SSRF risk). Constrain to public HTTP(S) destinations, validate redirect targets, enforce response size/time limits and require authenticated users.
8. **No CI results available**: GitHub Actions returned zero workflow runs. Local `npm ci --offline` was blocked by missing packages; therefore build, runtime tests and integration tests were **not** certified by this audit.

## Recommended order of execution
- **P0: Secure access first.** Set the app to private/internal usage, rotate credentials, implement workspace ownership and RLS, authenticated API middleware, scoped queries and authorization tests.
- **P1: Unify data.** Choose one managed PostgreSQL/Supabase project, migrate missing tables, backfill data, add unique keys, integrate team data and eliminate duplicate follow-up storage.
- **P2: Make the revenue journey work.** Test auth → brand → campaign → import → scoring → review → template approval → actual outreach → reply/lead status → follow-up → conversion → dashboard.
- **P3: Integrations.** Secure Resend/WhatsApp settings, domain verification, webhooks and reliable scheduling. Implement Paystack server-side pricing, webhook confirmation and entitlements.
- **P4: Release controls.** npm CI, lint, unit/integration/e2e checks, staging deploy, logs, backup/restore drills, rate limiting and operational monitoring.

## Acceptance criteria
- User A cannot access user B's workspace data via browser, Supabase API, or Express endpoints.
- No provider API secrets are available in browser-accessible metadata.
- An actual consented test lead completes the entire campaign-to-conversion workflow with persisted state after restart.
- Day 3/7 follow-up jobs survive restart and deliver at most once with retries.
- Invalid or manipulated Paystack amounts never activate paid plans.
- CI build and meaningful automated tests pass, and a staged deployment is smoke-tested.

## Environment (never commit live secrets)
```
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
DATABASE_URL=                 # legacy only until persistence is unified
SUPABASE_SERVICE_ROLE_KEY=    # server-only if needed; NEVER VITE_ prefixed
RESEND_API_KEY=               # server-only
RESEND_FROM_EMAIL=
PAYSTACK_SECRET_KEY=          # server-only
```

**Important:** This document is a source-code audit, **not** a declaration that the listed functionality works. No production database migration, payment, email, WhatsApp send or deployment has been executed.
