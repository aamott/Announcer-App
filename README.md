# AnnounceIt

> Update your website from your phone without touching your website.

AnnounceIt is a platform for **embeddable content widgets** that add dynamic content to static
websites. The flagship Phase 1 product is the **Announcement Widget**: embed once, then publish
announcements from a dashboard — no redeploys.

This repository is a **TypeScript monorepo** (npm workspaces). Phase 1 is an internal MVP that
validates the architecture for the full multi-widget platform. See `plan docs/` for the authoritative
specs and `plan docs/PHASE_1_BUILD_PLAN.md` for the broken-out implementation plan and agent hand-offs.

## Layout

```text
apps/
  dashboard/        React + Vite app  (dashboard.announceit.com)
  admin/            React + Vite app  (admin.announceit.com)
  widget-runtime/   Cloudflare Worker (widgets.announceit.com)
  api/              Cloudflare Worker (api.announceit.com) - authenticated billing API
packages/
  types/            Shared domain types (no runtime deps)
  permissions/      Pure role → capability logic (tested)
  billing/          Pure usage / spending-cap / threshold logic (tested)
  api-client/       Supabase client + typed data access
  ui/               Shared React design-system components
supabase/
  migrations/       SQL schema + RLS
  seed.sql
plan docs/          Product + architecture specifications
```

## Tech stack

React · TypeScript · Vite · Cloudflare Pages/Workers · Supabase (Auth + Postgres) · Stripe ·
Resend · Sentry · Cloudflare Turnstile.

## Getting started

```bash
npm install
cp .env.example .env        # fill in values

npm run dev:dashboard       # dashboard app        -> http://localhost:5173
npm run dev:api             # billing API worker   -> http://localhost:8787
npm run dev:worker          # widget runtime worker -> http://localhost:8788

npm run typecheck
npm run lint
npm run test:run            # offline unit/component suite
```

### Verifying billing (live, test mode)

The billing pipeline is provable end-to-end against Stripe **test mode** + your hosted
Supabase. Requires a full `.env` (Supabase URL + service role key, `STRIPE_SECRET_KEY` test key,
and a seeded `TEST_USER_ID`).

```bash
npm run db:migrate          # apply SQL migrations (tracked, idempotent)
node scripts/seed-test-data.mjs   # seed a real user + subscription + widget (prints TEST_USER_ID)

npm run verify:billing-api  # API endpoints: status / PAYG+cap / tier change (real Stripe sub)
npm run verify:payg         # full chain: usage_events -> billing core -> Stripe charge
npm run verify:worker       # widget runtime records billable views in the DB
```

### Local billing UI

To click through the Billing UI before auth (WP-06) exists, set in `.env`:

```bash
ALLOW_DEV_AUTH=true                 # API: honour the dev-user header (NEVER in prod)
VITE_DEV_USER_ID=<your TEST_USER_ID>
VITE_API_BASE_URL=http://localhost:8787
```

Then `npm run dev:api` + `npm run dev:dashboard` and open `/billing`. The dashboard sends
`X-Dev-User-Id`; the API treats it as the logged-in user. In production `ALLOW_DEV_AUTH=false`,
so the header is ignored and a real Supabase access token is required.

## Deploying

Phase 1 deploys as four Cloudflare units (two Workers + the dashboard and admin as Pages/static builds),
all backed by the same hosted Supabase project and Stripe account.

```bash
# One-time: authenticate wrangler
npx wrangler login

# Stripe products/prices (idempotent; writes STRIPE_PRICE_* into .env)
node scripts/stripe-setup.mjs

# Database: apply migrations to the hosted Supabase Postgres
npm run db:migrate

# API worker (billing). Set secrets, then deploy.
cd apps/api
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler secret put STRIPE_SECRET_KEY
# edit wrangler.toml [vars]: ALLOWED_ORIGINS=<dashboard origin>, ALLOW_DEV_AUTH="false"
npx wrangler deploy

# Widget runtime worker
cd ../widget-runtime
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler deploy

# Dashboard (static build -> Cloudflare Pages or any static host)
cd ../dashboard
# set build-time env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_API_BASE_URL=<api worker url>
npm run build      # outputs dist/

# Admin (static build -> Cloudflare Pages or any static host)
cd ../admin
# set build-time env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_API_URL=<api worker url>
npm run build      # outputs dist/
```

Do not configure a **Stripe webhook** yet unless a webhook route is added to the API worker.
Webhook handling is a follow-up work package; threshold-billing logic is already verified.

## Working as multiple agents

Read `plan docs/PHASE_1_BUILD_PLAN.md`. The **serial spine** (monorepo, shared types, permissions,
billing, DB schema, dashboard shell) is built first by the lead agent. After that, the feature work
packages (auth, widgets, content, sharing, analytics, billing UI, worker, admin, email, security)
fan out to parallel agents. The build plan contains verbatim hand-off instructions per package.

The **Widget Customizer / Design tab is deferred** pending a detailed design spec (themes, custom
HTML/CSS). The `Design` tab and a typed `WidgetConfig` contract exist as placeholders so it can be
added later without rework.
