# Deployment Guide

This repository deploys to Cloudflare as four production units:

- Dashboard -> Cloudflare Pages
- Admin -> Cloudflare Pages
- API -> Cloudflare Worker
- Widget runtime -> Cloudflare Worker

Supabase remains the hosted database and auth provider. Stripe backs billing. Resend and Turnstile are optional but recommended for production.

## Deployment model

- Pushes to `main` auto-deploy the Workers through GitHub Actions.
- Pushes to `main` auto-deploy the Pages apps through Cloudflare Pages Git integration.
- Worker runtime secrets are stored in Cloudflare, not GitHub.
- Pages build-time environment variables are stored in Cloudflare Pages, not in git.

## Production domains

Current Cloudflare deployments:

- `https://announceit-dashboard.pages.dev/` -> dashboard Pages project
- `https://announceit-admin.pages.dev/` -> admin Pages project
- `https://announceit-api.adam-amott-bcb.workers.dev/` -> API Worker
- `https://announceit-widget-runtime.adam-amott-bcb.workers.dev/` -> widget runtime Worker

Recommended future custom-domain mapping:

- `dashboard.<your-domain>` -> dashboard Pages project
- `admin.<your-domain>` -> admin Pages project
- `api.<your-domain>` -> API Worker
- `widgets.<your-domain>` -> widget runtime Worker

## One-time prerequisites

Complete these steps before enabling auto-deploys:

1. Connect the Git repository to GitHub.
2. Create a Cloudflare API token with permission to deploy Workers.
3. Add GitHub repository secrets:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
4. Authenticate Wrangler locally if you want to do first-time manual deploys.
5. Make sure Supabase production redirect URLs include the dashboard and admin domains.

## Cloudflare Pages setup

Create two separate Pages projects from the same repository.

### Dashboard Pages project

Use these settings:

- Production branch: `main`
- Root directory: repository root
- Build command: `npm run build --workspace @announceit/dashboard`
- Build output directory: `apps/dashboard/dist`

Set these environment variables in Cloudflare Pages:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_API_BASE_URL=https://announceit-api.adam-amott-bcb.workers.dev`
- `VITE_WIDGET_RUNTIME_URL=https://announceit-widget-runtime.adam-amott-bcb.workers.dev`

### Admin Pages project

Use these settings:

- Production branch: `main`
- Root directory: repository root
- Build command: `npm run build --workspace @announceit/admin`
- Build output directory: `apps/admin/dist`

Set these environment variables in Cloudflare Pages:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_API_URL=https://announceit-api.adam-amott-bcb.workers.dev`

## Cloudflare Worker setup

Two Workers are deployed from this repository:

- `apps/api/wrangler.toml`
- `apps/widget-runtime/wrangler.toml`

### API worker secrets

Set these secrets in Cloudflare for the API Worker:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET` — signing secret (`whsec_...`) for `POST /billing/webhook`. Create the webhook endpoint in the Stripe dashboard pointing at `https://<api-host>/billing/webhook` with events `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`. Without this secret the webhook endpoint fails closed (500) and subscription state is never reconciled.

Optional but recommended:

- `TURNSTILE_SECRET_KEY` — note: signup/login/password-reset run through Supabase Auth directly, so bot protection for those flows is configured in the Supabase Auth captcha settings (Cloudflare Turnstile), not in this worker. The worker secret is only needed if/when the API adds genuinely public endpoints.
- `RESEND_API_KEY`
- `EMAIL_FROM`

### API worker variables

Configure production values in `apps/api/wrangler.toml` or through Cloudflare environments:

- `ALLOWED_ORIGINS=https://announceit-dashboard.pages.dev,https://announceit-admin.pages.dev`
- `PAYG_CENTS_PER_VIEW`
- `ALLOW_DEV_AUTH` must remain `"false"`
- `DASHBOARD_URL=https://announceit-dashboard.pages.dev`

### Widget runtime worker secrets

Set these secrets in Cloudflare for the widget runtime Worker:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

### Widget runtime worker variables

Configure production values in `apps/widget-runtime/wrangler.toml` or through Cloudflare environments:

- `DEFAULT_CACHE_TTL_SECONDS`
- `PAYG_CENTS_PER_VIEW`

## GitHub Actions CI/CD

This repository includes two workflows.

### CI — `.github/workflows/ci.yml`

Runs on every pull request and every push to `main`:

- install dependencies (`npm ci --ignore-scripts`)
- `npm run typecheck`
- `npm run lint`
- `npm run test:run` with placeholder `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` values (no secrets needed — the dashboard routing test only requires the variables to be syntactically present)
- `npm audit --omit=dev --audit-level=high` — fails the build on new high/critical vulnerabilities in production dependencies only. Dev-only vulnerabilities (e.g. the known vitest 2.x chain) are visible in `npm audit` output but do not gate merging, since they cannot reach production artifacts.
- `wrangler deploy --dry-run` for both Workers — validates that each `wrangler.toml` builds and bundles without needing Cloudflare credentials.

Action references are pinned to full commit SHAs (with the version tag in a trailing comment) per supply-chain hardening practice and SonarCloud rule githubactions:S7637.

### CD — `.github/workflows/deploy-workers.yml`

Runs on pushes to `main` that touch `apps/api`, `apps/widget-runtime`, `packages`, or dependency files. Validation is intentionally not repeated here: the CI workflow covers the same commit on push to `main`, and required status checks (below) guarantee every merge passed CI. Both Workers are deployed in a single job because wrangler deploys are fast, idempotent, and `packages/**` changes usually affect both anyway.

The workflow only needs GitHub secrets for Cloudflare deployment:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

Worker application secrets remain stored in Cloudflare.

### Recommended branching process and branch protection

CI/CD only validates code if merges are forced through it. Configure in GitHub under Settings -> Branches -> Add branch ruleset (or classic branch protection) for `main`:

1. Require a pull request before merging (no direct pushes).
2. Require status checks to pass before merging, and select the `validate` check from the `CI` workflow.
3. Require branches to be up to date before merging.
4. (Optional) Require conversation resolution before merging.

With auto-merge enabled, a PR then merges only after `validate` is green.

### Database migrations

Migrations are deliberately NOT automated against production Supabase — a broken migration applied automatically on merge is unrecoverable damage. Recommended process:

1. Verify migrations locally first (`npm run db:migrate` against the dev `.env`).
2. Apply additive migrations to production BEFORE merging or deploying code that depends on them: `npm run db:migrate:prod`, which loads `DATABASE_URL` from the ignored `.env.prod` file. In particular, additive migration `0009_widget_lifecycle.sql` (`widgets.status`, `deleted_at`, `first_served_at`) must be applied before merging/deploying the lifecycle branch. The widget runtime has a short-lived legacy-read fallback to reduce skew risk, but the API lifecycle/collaboration paths still require the columns and the fallback is not a substitute for correct ordering.
3. Then merge/deploy the dependent code and verify the deploy workflow succeeds. Use `npm run db:verify` for the dev database or `npm run db:verify:prod` for production.
4. For destructive or large migrations, use a separate change window. Prefer expand/migrate/contract: additive schema first, dependent code second, destructive cleanup only after the old and new paths are proven.

## Recommended first deploy

Do one manual deploy first so you can verify Cloudflare resources and secrets before relying on automation.

### Manual API deploy

Run from the repository root:

```bash
npx wrangler secret put SUPABASE_URL --config apps/api/wrangler.toml
npx wrangler secret put SUPABASE_ANON_KEY --config apps/api/wrangler.toml
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY --config apps/api/wrangler.toml
npx wrangler secret put STRIPE_SECRET_KEY --config apps/api/wrangler.toml
npx wrangler secret put STRIPE_WEBHOOK_SECRET --config apps/api/wrangler.toml
npx wrangler deploy --config apps/api/wrangler.toml
```

### Manual widget runtime deploy

```bash
npx wrangler secret put SUPABASE_URL --config apps/widget-runtime/wrangler.toml
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY --config apps/widget-runtime/wrangler.toml
npx wrangler deploy --config apps/widget-runtime/wrangler.toml
```

## Supabase production checklist

Before public traffic reaches the apps, verify:

- auth redirect URLs include dashboard and admin domains
- allowed site URLs are correct
- admin users are marked with `is_admin = true`
- required migrations are applied
- seeded or initial production data exists if needed

## Billing and email checklist

Before using production billing/email:

- decide whether Stripe should remain in test mode or switch to production keys
- configure a Stripe webhook endpoint (`https://<api-host>/billing/webhook`) for the subscription/invoice events listed above and set `STRIPE_WEBHOOK_SECRET` on the API Worker — without it, payment completions, failures, and cancellations never reach the subscriptions mirror
- configure Resend if you want real collaboration emails by setting `RESEND_API_KEY` and `EMAIL_FROM` on the API Worker
- configure Turnstile in Supabase Auth captcha settings if you want production auth bot protection (signup/login go through Supabase Auth, not the API Worker)

## Release checklist

Run these before relying on a production release:

```bash
npm run typecheck
npm run lint
npm run test:run
```

When your production services are configured, also run:

```bash
npm run test:e2e
npm run verify:billing-e2e
```
