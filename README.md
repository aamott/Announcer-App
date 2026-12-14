# AnnounceIt

> Update your website from your phone without touching your website.

AnnounceIt is an embeddable content-widget platform for websites. Embed each widget once, and AnnounceIt handles its data management, hosting, and security. After that, owners update content from the dashboard instead of editing their websites. Widgets are locked to approved domains, preventing others from copying an embed onto another site and consuming the owner's view allowance. The Announcement widget is the first widget type; future types such as Events will let owners manage structured content without building backend functionality themselves.

Modularity is essential as more widget types are added. The Widgets page manages every widget instance and can filter by type, while the Content page organizes content items across widgets. Widgets can be shared with collaborators through role-based permissions. Editors can create content items such as announcements and events; these items reuse common fields and components where appropriate.

This repository is a **TypeScript monorepo** (npm workspaces). Phase 1 is complete — it validated the architecture for the full multi-widget platform. See **architecture.md** for the system blueprint and **plans/** for specifications + status-named work items. Agents: start with **AGENTS.md**.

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
plans/              Specifications + status-named work items (see architecture.md)
```

## Tech stack

React · TypeScript · Vite · Cloudflare Pages/Workers · Supabase (Auth + Postgres) · Stripe · Resend · Sentry · Cloudflare Turnstile.

## Getting started

```bash
npm install
cp .env.example .env        # fill in values

npm run dev:dashboard       # dashboard using root .env -> http://localhost:5173
npm run dev:dashboard:local # local Supabase + API + widget runtime; Mailpit captures Auth email
npm run dev:api             # billing API worker   -> http://localhost:8787
npm run dev:worker          # widget runtime worker -> http://localhost:8788

npm run typecheck
npm run lint
npm run test:run            # offline unit/component suite
```

The local dashboard command starts Supabase, the API, and the widget runtime with local settings so all three use the same database. Local Auth emails are captured at [http://127.0.0.1:54324](http://127.0.0.1:54324); they are not sent to a real mailbox. The regular dashboard command uses the Supabase URL and public key from the root `.env`.

During dashboard development, guided setup includes a development-only **Open local embed test page** shortcut (`/dev/embed-test/:widgetId`). It loads the real embed loader from the configured runtime and verifies the browser serve path without publishing a website. It is excluded from production routes and does not replace testing the snippet on the real site. When the runtime origin is localhost, run `npm run dev:worker` or use `npm run dev:dashboard:local`, which starts it automatically.

To deliver verification emails from hosted development, verify a sending domain in Resend and create an API key. In the `announceit-dev` Supabase project, open **Authentication → SMTP Settings** and enable custom SMTP with host `smtp.resend.com`, port `465`, username `resend`, the Resend API key as the password, and a sender address on that verified domain. In **Authentication → URL Configuration**, allow the dashboard origin used for signup redirects (for local browser testing: `http://localhost:5173/**`). Supabase Auth SMTP is separate from the Resend API key used by the API worker; keep credentials in the Supabase dashboard or server-side environment, never in a `VITE_` variable.

### Verifying billing (live, test mode)

Run billing verification against Stripe **test mode** and the dedicated dev Supabase project. The invoice adapter tests use a Stripe sandbox key and provisioned tier prices. The hosted PAYG test creates disposable users and subscriptions, then exercises the deployed Workers and renewal webhook. See the [Stripe setup](DEPLOYMENT.md#api-worker-secrets) and [database migration workflow](DEPLOYMENT.md#database-migrations) for prerequisites.

```bash
npm run db:migrate          # apply pending CLI-tracked migrations to dev
node --env-file=.env scripts/seed-test-data.mjs   # seed fixtures for suites that use TEST_USER_ID or TEST_WIDGET_ID

npm run verify:billing-api  # API endpoints: status / PAYG+cap / tier change (real Stripe sub)
npm run verify:payg         # disposable Stripe sandbox invoice and subscription checks
VERIFY_PAYG_LIVE=deployed npm run verify:billing-api -- payg-live.integration  # hosted usage, caps, and renewal invoices
npm run verify:worker       # widget runtime records billable views in the DB
```

### Local billing UI

To click through the Billing UI without signing in locally, set in `.env`:

```bash
ALLOW_DEV_AUTH=true                 # API: honour the dev-user header (NEVER in prod)
VITE_DEV_USER_ID=<your TEST_USER_ID>
VITE_API_BASE_URL=http://localhost:8787
```

Then `npm run dev:api` + `npm run dev:dashboard` and open `/billing`. The dashboard sends `X-Dev-User-Id`; the API treats it as the logged-in user. In production `ALLOW_DEV_AUTH=false`, so the header is ignored and a real Supabase access token is required.

## Deploying

Phase 1 deploys as four Cloudflare units (two Workers + the dashboard and admin as Pages/static builds), backed by the production Supabase project and Stripe account. Local development uses a separate Supabase project. Database deployments use GitHub `develop` → dev and `main` → production through the Supabase integration. Follow the migration ordering and safety requirements in [Database migrations](DEPLOYMENT.md#database-migrations).

```bash
# One-time: authenticate wrangler
npx wrangler login

# Stripe products/prices (idempotent; lookup-key based)
# Use STRIPE_SETUP_SECRET_KEY with Products/Prices write; runtime keys stay read-only for prices.
node --env-file=.env scripts/stripe-setup.mjs

# Database: preview hosted migration state; remove --dry-run only after review
npm run db:migrate:prod -- --dry-run

# API worker (billing). Set secrets, then deploy.
cd apps/api
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put STRIPE_WEBHOOK_SECRET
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

Stripe webhook handling is implemented at `POST /billing/webhook`. Configure an endpoint per environment and set `STRIPE_WEBHOOK_SECRET` as described in [DEPLOYMENT.md](DEPLOYMENT.md#api-worker-secrets) before relying on hosted billing reconciliation.

## Working as multiple agents

Read **AGENTS.md**, then `ls plans/` to find status-named work items. Work-package structure, active detail, and hand-off instructions live in those files.
