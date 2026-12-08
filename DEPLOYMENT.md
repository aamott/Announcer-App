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

Runs on pushes to `main` that touch `apps/api`, `apps/widget-runtime`, `packages`, or dependency files. Validation is intentionally not repeated here: the CI workflow covers the same commit on push to `main`, and branch protection (below) should require every merge to pass CI. Both Workers are deployed in a single job because wrangler deploys are fast, idempotent, and `packages/**` changes usually affect both anyway.

The workflow only needs GitHub secrets for Cloudflare deployment:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

Worker application secrets remain stored in Cloudflare.

### Recommended branching process and branch protection

CI/CD only validates code reliably if merges are forced through it. When available for the repository plan/visibility, configure GitHub rulesets or classic branch protection for both `main` and `develop`:

1. Require a pull request before merging (no direct pushes).
2. Require status checks to pass before merging, and select the `validate` check from the `CI` workflow.
3. Require branches to be up to date before merging.
4. (Optional) Require conversation resolution before merging.

The current private repository plan does not expose branch protection/rulesets, so PR-only flow and green `validate` checks are currently process requirements rather than GitHub-enforced controls. Do not direct-push to either deployment branch.

With auto-merge enabled, a PR then merges only after `validate` is green.

### Database migrations

Supabase's GitHub integration deploys `develop` to the separate dev project and `main` to production. **Do not enable automatic deployment on an unreconciled existing database.** No remote integration is enabled by repository changes alone.

- Install the pinned CLI with `npm ci`; authenticate privately using `npx supabase login`.
- Linking is optional because npm scripts target explicit project refs. If linking, link this checkout to **dev only** and never relink the everyday checkout to production.
- `npm run db:migrate -- --dry-run` previews migrations on the dev project; `npm run db:migrate` applies them after confirmation. For a local CLI stack use `npx supabase db push` without `--remote`.
- `npm run db:migrate:prod -- --dry-run` explicitly targets the known production project. `npm run db:migrate:prod` is a manual fallback after history reconciliation and explicit owner approval; never add `--yes` as a default.
- Migration commands use CLI authentication, not `DATABASE_URL`. Do not put passwords or connection strings in CLI arguments or enable debug logging around credentials. CLI hosted connections can use Supabase's shared pooler on IPv4-only networks.
- The existing schema diagnostic commands still use `DATABASE_URL`: `npm run db:verify` reads dev `.env`, and `npm run db:verify:prod` reads `.env.prod`. These are basic schema diagnostics, not complete migration-history or policy verification.
- `.env.prod` needs only `DATABASE_URL` for diagnostics. Production app secrets remain in Cloudflare/Supabase, not in this file. Review local `.env`, per-app env files, and `.dev.vars` separately so runtime apps also use dev credentials.

#### One-time adoption of Supabase migration history

Adoption was completed for the hosted dev and production projects on 2026-12-08. Retain this section as the authoritative mapping while the legacy table remains.

The former runner tracked filenames in `public.schema_migrations`. Supabase tracks versions in `supabase_migrations.schema_migrations`; it cannot infer the old history. Existing SQL files were renamed, in order, without changing their contents. Historical comments may still use their original names.

| Legacy version | Supabase version | Migration                      |
| -------------- | ---------------- | ------------------------------ |
| 0001           | 20261207230844   | init                           |
| 0002           | 20261207230846   | rls                            |
| 0003           | 20261207230848   | billing_customer               |
| 0004           | 20261207230850   | auth_profile_provisioning      |
| 0005           | 20261207230852   | widget_select_owner_policy     |
| 0006           | 20261207230853   | widget_config_max_items        |
| 0007           | 20261207230855   | rls_hardening                  |
| 0008           | 20261207230857   | widget_config_drop_custom_html |
| 0009           | 20261207230859   | widget_lifecycle               |
| 0010           | 20261207230901   | announcement_scheduling        |

1. Keep **Deploy to production** off for both projects during adoption. Confirm the production backup/recovery path before changing its history.
2. On each existing database, inspect the legacy history, Supabase history (if present), and actual schema. Do not assume all ten migrations ran. A new empty dev project needs no repair: apply the repository migrations normally.
3. For each migration verified as already applied, use `npx supabase migration repair <version> --status applied --remote=<project-ref>`. This changes tracking metadata only; it must not be used to conceal missing schema changes. Pause for owner confirmation before production repair.
4. Run `npx supabase migration list --remote=<project-ref>` and `npx supabase db push --remote=<project-ref> --dry-run`. Stop on unexpected pending migrations, history mismatches, or schema drift. Never reset production or replay initialization SQL over existing tables.
5. Apply any genuinely pending migrations only after review. The old `scripts/db-migrate.mjs` refuses the timestamp migrations; do not switch back to its independent history. Leave the old tracking table intact during cutover.

#### GitHub integration setup

In **Project Settings → Integrations → GitHub**, authorize only this repository (`aamott/Announcer-App`), use working directory `.`, and select the corresponding GitHub production branch:

| Supabase project     | GitHub production branch |
| -------------------- | ------------------------ |
| Separate dev project | `develop`                |
| Production project   | `main`                   |

The integration calls the tracked branch "production" even for the dev project. GitHub deployment is available on all plans; automatic preview branching is optional and requires Pro. Leave automatic branching off initially. After dev validation and production history reconciliation, enable **Deploy to production** on each project. Confirm the selected branch before enabling it.

Keep `db.seed.enabled` false and do not add `remotes` entries just to connect projects: configuration/seed sync on persistent projects is opt-in. This avoids applying local Auth URLs to production. GitHub deploys migrations; it does not copy production user data or provision app environment secrets. Fresh projects may also require explicit Data API grants; verify grants as well as RLS before treating dev as equivalent to production.

#### Ongoing changes

1. Create new migrations with `npx supabase migration new <name>`; never rename or edit an applied migration after this cutover.
2. Merge a migration-only PR to `develop`, wait for Supabase deployment, then verify schema, RLS, Auth, and the affected app flows on dev.
3. Promote the migration-only change to `main` and wait for the production Supabase deployment to succeed. Only then merge/deploy dependent application code. Cloudflare and Supabase deploy independently; same-commit ordering is not guaranteed.
4. Require the existing CI checks. If preview branching is enabled later, also require its migration validation check. Watch Supabase deployment logs and subscribe to failure notifications; failed deployment is not a successful rollback of earlier migrations.
5. Destructive or large migrations require a separate approved change window. Prefer expand/migrate/contract: additive schema, dependent code, then cleanup after old paths are retired.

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
