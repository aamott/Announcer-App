# Deployment Guide

This repository deploys to Cloudflare as four production units plus hosted development Workers:

- Dashboard -> Cloudflare Pages
- Admin -> Cloudflare Pages
- API -> Cloudflare Worker
- Widget runtime -> Cloudflare Worker

Supabase remains the hosted database and auth provider. Stripe backs billing. Resend and Turnstile are optional but recommended for production.

## Deployment model

- `main` is production. Pushes to `main` auto-deploy production Workers through GitHub Actions and production Pages apps through Cloudflare Pages Git integration.
- `develop` is hosted development. Pushes to `develop` auto-deploy the `dev` Worker environments through GitHub Actions; Cloudflare Pages serves the branch at stable preview aliases.
- Production uses the production Supabase project. Hosted development uses the separate dev Supabase project. Do not point one at the other's database, Auth users, or service-role keys.
- Worker runtime secrets are stored in Cloudflare, not GitHub, and are environment-specific.
- Pages build-time environment variables are stored in Cloudflare Pages, not in git. Pages has separate Production and Preview variable sets; changing them requires a fresh deployment because Vite embeds them at build time.

## Current domains

Current Cloudflare production deployments:

- `https://announceit-dashboard.pages.dev/` -> dashboard Pages project (`main`)
- `https://announceit-admin.pages.dev/` -> admin Pages project (`main`)
- `https://announceit-api.adam-amott-bcb.workers.dev/` -> production API Worker
- `https://announceit-widget-runtime.adam-amott-bcb.workers.dev/` -> production widget runtime Worker

Current hosted development deployments:

- `https://develop.announceit-dashboard.pages.dev/` -> dashboard Pages preview alias (`develop`)
- `https://develop.announceit-admin.pages.dev/` -> admin Pages preview alias (`develop`)
- `https://announceit-api-dev.adam-amott-bcb.workers.dev/` -> dev API Worker
- `https://announceit-widget-runtime-dev.adam-amott-bcb.workers.dev/` -> dev widget runtime Worker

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
5. Make sure Supabase Auth redirect URLs are configured separately in the production and dev projects.

## Cloudflare Pages setup

Create two separate Pages projects from the same repository.

### Dashboard Pages project

Use these settings:

- Production branch: `main`
- Root directory: repository root
- Build command: `npm run build --workspace @announceit/dashboard`
- Build output directory: apps/dashboard/dist (generated)

Set these environment variables in Cloudflare Pages. Production values use production infrastructure:

- `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` — production Supabase project
- `VITE_API_BASE_URL=https://announceit-api.adam-amott-bcb.workers.dev`
- `VITE_WIDGET_RUNTIME_URL=https://announceit-widget-runtime.adam-amott-bcb.workers.dev`

Preview values use hosted development infrastructure:

- `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` — dev Supabase project
- `VITE_API_BASE_URL=https://announceit-api-dev.adam-amott-bcb.workers.dev`
- `VITE_WIDGET_RUNTIME_URL=https://announceit-widget-runtime-dev.adam-amott-bcb.workers.dev`

### Admin Pages project

Use these settings:

- Production branch: `main`
- Root directory: repository root
- Build command: `npm run build --workspace @announceit/admin`
- Build output directory: apps/admin/dist (generated)

Set these environment variables in Cloudflare Pages. Production values use production infrastructure:

- `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` — production Supabase project
- `VITE_API_URL=https://announceit-api.adam-amott-bcb.workers.dev`

Preview values use hosted development infrastructure:

- `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` — dev Supabase project
- `VITE_API_URL=https://announceit-api-dev.adam-amott-bcb.workers.dev`

## Supabase Auth URL configuration

Configure Auth URLs independently in each Supabase project. Production should use exact production dashboard/admin origins and a production Site URL. The dev project uses:

- Site URL: `https://develop.announceit-dashboard.pages.dev`
- Additional redirect URLs:
  - `http://localhost:5173/**`
  - `http://127.0.0.1:5173/**`
  - `https://develop.announceit-dashboard.pages.dev/**`
  - `https://develop.announceit-admin.pages.dev/**`
  - `https://**.announceit-dashboard.pages.dev/**`
  - `https://**.announceit-admin.pages.dev/**`

The `**` preview patterns are appropriate for the dev project so immutable/hash and branch Pages previews can complete email confirmation, password recovery, and OAuth redirects. Keep production redirect rules exact rather than wildcarded.

## Cloudflare Worker setup

Two Workers are deployed from this repository:

- `apps/api/wrangler.toml`
- `apps/widget-runtime/wrangler.toml`

Each config has a top-level production environment and a named `dev` environment (`--env dev`). Wrangler does not inherit `vars` or secrets into named environments, so every required value must be present in the target environment. Deploy production without `--env`; deploy hosted development with `--env dev`.

### API worker secrets

Set these secrets in Cloudflare for the API Worker. Use production values without `--env` and dev values with `--env dev`; do not copy production service-role keys into dev:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET` — signing secret (`whsec_...`) for `POST /billing/webhook`. Create a separate endpoint per environment with `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, and `invoice.payment_failed`. Add `invoice.created` before enabling PAYG so the Worker can attach the closing balance to the draft renewal invoice. The handler rejects requests without a valid signature and accepts both pre-Basil and Basil+ invoice payloads. Use API version `2026-11-18.endive` and revalidate before advancing it.

Stripe hosted development and production-test must use separate sandbox accounts, separate restricted runtime keys, and separate webhook endpoints. Use the `aamott` test sandbox only for production-test and the separate `aamott sandbox` sandbox only for hosted/local development; never point one sandbox's keys or webhooks at the other environment's Worker.

Create restricted runtime keys in the correct Stripe environment with Customers write, Checkout Sessions write, Customer Portal Sessions write, Prices read, and Subscriptions write. Add Invoices write only where PAYG executes. The runtime no longer attaches payment methods directly. Test fixtures that provision cards and invoices need a separate credential with Payment Methods write, Invoices write, and Test Clocks write; use it only with the hosted development sandbox, never as a Worker secret. Provisioning keys own Products and Prices write. See Stripe's [restricted key permission reference](https://docs.stripe.com/stripe-apps/reference/permissions).

Before setting `HOSTED_BILLING_ENABLED=true`, apply the Checkout migration, configure the webhook, and enable invoice history and payment-method updates in the default Stripe Customer Portal. Keep portal plan switching disabled so paid-tier changes follow the dashboard's proration flow. Configure Stripe's renewal retries to end in a canceled or unpaid subscription and confirm failed-payment delivery. Review Stripe tax registrations, enabled payment methods, refund and dispute alerts in Workbench before processing live payments.

`VERIFY_HOSTED_CHECKOUT=deployed npm run verify:billing-api -- checkout.integration` submits a test card through Stripe and waits for the development Worker to reconcile the real webhook. Install the Playwright Chromium browser first. `VERIFY_HOSTED_CHECKOUT=local` runs the same purchase against hosted dev Supabase and sends a test-signed copy of the Checkout event to the local handler. Both modes require the dev Stripe sandbox and use disposable accounts.

`VERIFY_PAYMENT_RECOVERY=true npm run verify:billing-api -- payment-recovery.integration` advances a disposable dev subscription through renewal failure and recovery using a [Stripe Test Clock](https://docs.stripe.com/billing/testing/test-clocks). Its fixture key allowances are separate from the production runtime key.

Price provisioning is a separate setup operation: run `node --env-file=.env scripts/stripe-setup.mjs` with `STRIPE_SETUP_SECRET_KEY` (a test-mode restricted key with only Products/Prices write) before deploying code that expects new or changed tier prices. Keep setup keys out of Cloudflare Workers and remove them after provisioning. The API resolves active prices by lookup key and fails loudly if provisioning has not run.

Optional but recommended:

- `TURNSTILE_SECRET_KEY` — note: signup/login/password-reset run through Supabase Auth directly, so bot protection for those flows is configured in the Supabase Auth captcha settings (Cloudflare Turnstile), not in this worker. The worker secret is only needed if/when the API adds genuinely public endpoints.
- `RESEND_API_KEY` and `EMAIL_FROM` — production/live email only by default. Leave them unset in dev unless using a dedicated test sender; without them collaboration emails persist but delivery no-ops.

### API worker variables

Configure values in `apps/api/wrangler.toml` or through Cloudflare environments:

- Production `ALLOWED_ORIGINS=https://announceit-dashboard.pages.dev,https://announceit-admin.pages.dev`
- Dev `ALLOWED_ORIGINS=https://develop.announceit-dashboard.pages.dev,https://develop.announceit-admin.pages.dev,https://*.announceit-dashboard.pages.dev,https://*.announceit-admin.pages.dev` so stable branch aliases and immutable/hash Pages previews can use the dev API. The leading-subdomain wildcard does not match the bare production Pages hostnames.
- `HOSTED_BILLING_ENABLED` enables initial purchases and Portal sessions after payment setup. Hosted development uses the Stripe sandbox. Production starts with this switch off.
- `ALLOW_DEV_AUTH` must remain `"false"` in both hosted environments
- Production `DASHBOARD_URL=https://announceit-dashboard.pages.dev`
- Dev `DASHBOARD_URL=https://develop.announceit-dashboard.pages.dev`

### Agent MCP pilot (hosted development)

The pilot is available only on the dev API Worker's `/mcp` endpoint. Apply the pilot migration to the dedicated dev Supabase project before the dependent API and dashboard deployment. Set a randomly generated dev-only `AGENT_MCP_SIGNING_KEY` of at least 32 characters with `wrangler secret put AGENT_MCP_SIGNING_KEY --env dev` from the API workspace. Keep it in the operator secret store. The route stays closed until its flag, signing key, rate limit binding, and dev runtime URL are configured.

Issue a one-day pilot credential with the operator script. Supply an owner and one or more widgets they own. Omit `--draft` for read-only access. The command prints the path to a private temporary file it creates. The resulting environment variable is `ANNOUNCEIT_MCP_TOKEN`.

```bash
node --env-file=.env --env-file=/path/to/dev-mcp.env scripts/agent-pilot.mjs issue \
  --owner OWNER_ID --widget WIDGET_ID --name 'Release editor' --draft
node --env-file=.env scripts/agent-pilot.mjs revoke CONNECTION_ID
```

Use the deployed dev API URL with the Claude Code remote HTTP server configuration or Codex's streamable HTTP MCP configuration. Reference `ANNOUNCEIT_MCP_TOKEN` from the client environment. The connected server supplies instructions, a workflow prompt, and a Markdown resource. See [Claude Code setup](https://code.claude.com/docs/en/mcp) and [Codex setup](https://learn.chatgpt.com/docs/extend/mcp?surface=cli).

Run `supabase test db` locally. To run the disposable-account SDK smoke against the hosted dev Worker, load the dedicated dev database credentials and the dev signing secret and set `VERIFY_AGENT_MCP=deployed`. For an in-process API and local database use `VERIFY_AGENT_MCP=local`.

```bash
VERIFY_AGENT_MCP=deployed node --env-file=.env --env-file=/path/to/dev-mcp.env \
  node_modules/vitest/vitest.mjs run --config apps/api/vitest.integration.config.ts agent-mcp
```

Rollback by disabling the dev `AGENT_MCP_ENABLED` switch and redeploying the API Worker. Revoke any affected connections. Retain migration history and let the dashboard manage any drafts already saved.

### Agent browser sign-in

Hosted dev adds a Workers KV namespace bound as `OAUTH_KV`, the exact dev MCP URL in `AGENT_OAUTH_RESOURCE`, and preview-only `VITE_AGENT_OAUTH_ENABLED=true` on the dashboard Pages project. The OAuth Worker uses the existing dev rate limit. Apply the OAuth connection migration before deploying the API and dashboard. The OAuth consent screen lives at `/agent/authorize` on the configured dashboard origin. Keep the authenticated screen's anti-framing and referrer headers.

The setup link under Account provides the supported Claude Code and Codex commands. Client login uses the existing browser sign-in and asks the owner to approve selected widgets. The OAuth access token is for MCP only. Dashboard revocation applies immediately to data tools, even while an edge cache still holds the token. New app connections expire after 30 days. The pilot-token settings continue to support operator-issued hosted-dev credentials.

Run the OAuth flow suite on hosted dev with the dedicated dev Supabase credentials after deploying the Worker.

```bash
VERIFY_AGENT_OAUTH=deployed node --env-file=.env \
  node_modules/vitest/vitest.mjs run --config apps/api/vitest.integration.config.ts agent-oauth
```

Before public activation, create a separate production OAuth namespace and configure the exact production API resource and dashboard origins. Apply the migration before the dependent API deploy. Test sign-in, approval, revocation, and a GitHub Pages embed in both clients before exposing the production setup link. To roll back browser sign-in, remove `AGENT_OAUTH_RESOURCE` and redeploy the API Worker. Remove the dashboard setup flag on its next deploy.

### Widget runtime worker secrets

Set these secrets in Cloudflare for the widget runtime Worker. Use production values without `--env` and dev values with `--env dev`:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

### Widget runtime worker variables

Configure values in `apps/widget-runtime/wrangler.toml` or through Cloudflare environments. They must be duplicated explicitly under `[env.dev.vars]` because Wrangler does not inherit them:

- `DEFAULT_CACHE_TTL_SECONDS`

### Widget billing monitoring

Both widget workers enable Workers Logs and retain application warnings. The runtime samples healthy operations at 1% and leaves invocation logs disabled. In the worker's Observability view, filter on `event = widget_billing` and chart p95 of `duration_ms` per `operation` for healthy outcomes. The operations are `billing_read`, `announcement_read`, and `usage_write`. Normal subscription reads are part of the widget query. `billing_read` measures the usage lookup and any fallback subscription read. To estimate either failure rate, divide its warning count by that count plus 100 times the matching operation's healthy sample count. Check sample volume before interpreting percentiles or rates.

Filter billing reads by `payload_format` to compare `rendered` and `legacy` callers. Check the two environments independently. Retiring the unversioned raw fields depends on the script cache's stale window and migration of integrations that read the raw fields. Include traffic volume and known integration usage in that review because an empty 1% sample does not establish that all callers migrated.

In [Cloudflare Monitors](https://developers.cloudflare.com/notifications/monitors/), create two account-scoped threshold monitors on Workers Logs, if the dataset is available. Filter both to the target worker, warning severity, and `event = widget_billing`. Count matching records.

| Monitor                   | Operation      | Outcome     | Starting threshold       |
| ------------------------- | -------------- | ----------- | ------------------------ |
| Widget billing fails open | `billing_read` | `fail_open` | At least 3 in 15 minutes |
| Widget usage writes fail  | `usage_write`  | `failed`    | At least 3 in 15 minutes |

Choose an available evaluation interval within the window and an approved notification destination. Verify query matches and delivery in a disposable dev worker using a fixture backend returning 503 for the relevant operation. A failed billing read must still leave the widget payload available. Investigate either production alert before enabling PAYG reporting. During a write incident, failed usage events may be absent from the database.

## GitHub Actions CI/CD

Before deploying an API Worker with `get_widget_preview`, apply its preview RPC migration to that environment's Supabase project. The dashboard build emits the matching standalone renderer at `/widget-preview-v1.js`. The API tool returns the dashboard URL for its renderer revision. Increment the version in `packages/widget-renderer/src/preview-version.ts` when the renderer or offline contract changes. Validate the linked artifact and a local review round trip after the Pages and Worker deployments agree on the version.

This repository includes two workflows.

### CI — `.github/workflows/ci.yml`

Runs on every pull request and every push to `main` and `develop`:

- install dependencies (`npm ci --ignore-scripts`)
- `npm run verify` — format, lint with zero warnings, contrast, typecheck, and tests. Warnings emitted by these checks fail verification. Tests use placeholder `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` values (no secrets needed — the dashboard routing test only requires the variables to be syntactically present)
- `npm audit --omit=dev --audit-level=high` — fails the build on new high/critical vulnerabilities in production dependencies only. Dev-only vulnerabilities (e.g. the known vitest 2.x chain) are visible in `npm audit` output but do not gate merging, since they cannot reach production artifacts.
- `wrangler deploy --dry-run` for both production and `dev` Worker environments — validates that each `wrangler.toml` builds and bundles without needing Cloudflare credentials, including environment-specific `vars`.

A separate `sonar` job runs on every pull request and push. It re-runs the unit tests with V8 coverage (`npm run test:coverage` → `coverage/lcov.info`) and then runs `SonarSource/sonarqube-scan-action`, configured by `sonar-project.properties` (project key `aamott_Announcer-App`, org `aamott`). This switched the project from SonarCloud **automatic analysis** to **CI-based analysis**, which is what enables coverage import, secrets detection, and CSS analysis. The project must keep its analysis method set to CI-based in SonarCloud or scanner analyses are rejected. The job needs the GitHub secret `SONAR_TOKEN` (SonarCloud → User → My Account → Security → Generate Token). On the free SonarCloud plan, branch results are viewable only for `main` and PR decoration only for PRs targeting `main`, but the `SonarCloud Code Analysis` check posts on every PR — including `develop` PRs, where it is a required branch-protection check.

Action references are pinned to full commit SHAs (with the version tag in a trailing comment) per supply-chain hardening practice and SonarCloud rule githubactions:S7637.

### CD — `.github/workflows/deploy-workers.yml`

Runs on pushes to `main` and `develop` that touch `apps/api`, `apps/widget-runtime`, `packages`, or dependency files. Validation is intentionally not repeated here: the CI workflow covers the same commit, and branch protection requires every merge to pass CI. `main` deploys the top-level production Workers; `develop` deploys the named `dev` Worker environments. Both Workers are deployed in a single job because wrangler deploys are fast, idempotent, and `packages/**` changes usually affect both anyway.

The workflow only needs GitHub secrets for Cloudflare deployment:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

Worker application secrets remain stored in Cloudflare.

### Recommended branching process and branch protection

CI/CD only validates code reliably if merges are forced through it. The active GitHub `protect` ruleset applies to both `main` and `develop` and:

1. Requires a pull request before merging (no direct pushes).
2. Requires the `validate`, `SonarCloud Code Analysis`, and both Cloudflare Pages checks (`announceit-admin` and `announceit-dashboard`) to pass before merging. Supabase Preview is intentionally not required while automatic preview branches are disabled and the check reports as skipped.
3. Blocks branch deletion and non-fast-forward updates.

Do not bypass the ruleset or direct-push to either deployment branch. With auto-merge enabled, a PR merges only after all required checks are green.

### Database migrations

Supabase's GitHub integration deploys `develop` to the separate dev project and `main` to production. **Do not enable automatic deployment on an unreconciled existing database.** No remote integration is enabled by repository changes alone.

- Install the pinned CLI with `npm ci`; authenticate privately using `npx supabase login`.
- Linking is optional because npm scripts target explicit project refs. If linking, link this checkout to **dev only** and never relink the everyday checkout to production.
- `npm run db:migrate -- --dry-run` previews migrations on the dev project; `npm run db:migrate` applies them after confirmation. For a local CLI stack use `npx supabase db push` without `--remote`.
- `npm run db:migrate:prod -- --dry-run` explicitly targets the known production project. `npm run db:migrate:prod` is a manual fallback after history reconciliation and explicit owner approval; never add `--yes` as a default.
- Migration commands use CLI authentication, not `DATABASE_URL`. Do not put passwords or connection strings in CLI arguments or enable debug logging around credentials. CLI hosted connections can use Supabase's shared pooler on IPv4-only networks.
- The existing schema diagnostic commands still use `DATABASE_URL`: `npm run db:verify` reads dev `.env`, and `npm run db:verify:prod` reads `.env.prod`. They verify TLS certificates; `supabase/certificates/prod-ca-2021.crt` is Supabase's public database CA, not a secret. These are basic schema diagnostics, not complete migration-history or policy verification.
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

The daily widget usage migration backfills totals from `usage_events` under a write lock and installs the maintenance trigger in the same transaction. Test the backfill duration on representative data before promotion. Verify the service-role `sum_owner_widget_views_since` RPC is live before deploying its worker callers. Rolling back the workers restores the raw-event reader while the additive migration continues maintaining totals.

Deploy the `dashboard_daily_usage` migration before the dashboard that calls `list_widget_usage_days`. In hosted dev, verify the RPC as a signed-in widget member before releasing the dashboard. The migration reuses existing daily totals and needs no backfill.

Deploy `atomic_widget_lifecycle_audit`, `widget_config_compare_and_swap`, `check_accepted_invitation_access`, and `version_stripe_subscription_mirror` before their API worker and dashboard callers. In hosted dev, check lifecycle and invitation RPCs as the service role, save configuration as a widget editor, and confirm Stripe webhooks advance the mirror revision.

Deploy `version_announcement_edits` before the dashboard update that checks entry revisions. In hosted development, verify that a stale edit is rejected and a fresh edit succeeds. `consistent_agent_reads` retains the existing MCP RPC contract.

Deploy `notification_delivery_retries` before the API worker that calls `create_email_notification` and `claim_email_retries`. The worker processes two due email retries per hourly run when Resend is configured, at minute 17 in production and minute 47 in hosted dev. Use `email.send.failed`, `email.send.accepted_unrecorded`, and `email.retry.failed` to investigate failures. Row attempts and the next retry time are recorded in `notifications`.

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

Keep `PAYG_ACTIVATED = "false"` in the API and widget Wrangler configs for launch. Review stored PAYG opt-ins and verify the reporting loop before enabling it in both workers. Test-account opt-ins must remain limited to test environments.

Before using production billing/email:

- decide whether Stripe should remain in test mode or switch to production keys
- configure a Stripe webhook endpoint (`https://<api-host>/billing/webhook`) for the subscription/invoice events listed above and set `STRIPE_WEBHOOK_SECRET` on the API Worker — without it, payment completions, failures, and cancellations never reach the subscriptions mirror
- configure Resend if you want real collaboration emails by setting `RESEND_API_KEY` and `EMAIL_FROM` on the API Worker
- configure Turnstile in Supabase Auth captcha settings if you want production auth bot protection (signup/login go through Supabase Auth, not the API Worker)

### Production Stripe activation gates

Keep production `HOSTED_BILLING_ENABLED=false` until every Checkout gate passes. Hosted development may use the Stripe sandbox and disposable accounts; never use production customers for validation.

**Hosted billing / Checkout gate**

- [ ] Confirm production has its own Stripe account, restricted runtime key, webhook endpoint/signing secret, active tier prices, and applied Checkout migration. Follow [API worker secrets](#api-worker-secrets) and [API worker variables](#api-worker-variables).
- [ ] Confirm the production runtime key has only the listed runtime permissions: Customers write, Checkout Sessions write, Customer Portal Sessions write, Prices read, Subscriptions write. Add Invoices write only when enabling PAYG.
- [ ] Confirm each environment's endpoint subscribes to the required base events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, and `invoice.payment_failed`. Add `invoice.created` to the hosted-dev endpoint before PAYG validation, and to production before PAYG activation.
- [ ] In hosted development, run `VERIFY_HOSTED_CHECKOUT=deployed npm run verify:billing-api -- checkout.integration` and confirm the Stripe delivery log and development API show successful signed webhook reconciliation.
- [ ] In hosted development, use a disposable paid test subscription to create a Customer Portal session. Confirm invoice history and payment-method updates work, and plan switching is unavailable. The default portal configuration guidance is in [API worker secrets](#api-worker-secrets).
- [ ] Run `VERIFY_PAYMENT_RECOVERY=true npm run verify:billing-api -- payment-recovery.integration` with the separate dev-only fixture key. Confirm renewal failure, recovery, and webhook deduplication complete successfully.
- [ ] Review tax registrations, payment methods, renewal retry outcomes, refund/dispute alerts, and secret/environment separation before changing production `HOSTED_BILLING_ENABLED` to `true`.

**PAYG gate**

- [ ] Keep `PAYG_ACTIVATED="false"` in both production Worker configs while validating. Use the hosted dev sandbox to test the enabled state before production activation.
- [ ] Verify the PAYG webhook subscription includes `invoice.created`, and the runtime key used for the test has Invoices write. Do not grant Test Clocks or Payment Methods write to a Worker runtime key.
- [ ] Run `VERIFY_PAYG_LIVE=deployed npm run verify:billing-api -- payg-live.integration` to verify both tier rates, excess views at the spending cap, early collection, and actual draft renewal webhooks. Use the separate Test Clocks fixture key only for development recovery tests.
- [ ] Record measured serving and Stripe costs and verify each tier's PAYG rate remains above marginal cost at the tested maximum load. Confirm usage reporting and billing reconciliation agree.
- [ ] Keep PAYG disabled until every test, margin review, and usage reconciliation passes. After validation, enable `PAYG_ACTIVATED="true"` independently in both production Workers; this is a separate release gate from enabling Checkout with `HOSTED_BILLING_ENABLED`.

For an unresolved PAYG operation, query `private.payg_cycles` for a non-null `operation_id` and `operation_at` older than 20 hours. Reconcile using the Stripe threshold invoice's `announceit_payg_operation` metadata or the renewal invoice ID in `operation_invoice_id`. Record settlement with `finish_payg_invoice` only after checking that the expected amount is on the correct invoice. Stripe's idempotency retention is finite, so expired claims require this review before any subsequent billing attempt.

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

### Sharing activation

Apply all three sharing migrations before setting `WIDGET_INVITATIONS_ENABLED=true`. Retain Supabase email confirmation for password accounts in every environment. The acceptance transaction verifies the confirmed Auth email and refuses pending email changes. The recipient review endpoint treats link opens as reads. Configure a dedicated Resend test sender if a hosted dev run must assert actual email delivery.

`VERIFY_SHARING=deployed npm run verify:billing-api -- sharing-lifecycle.integration` runs through disposable signed-in dev users. Use `VERIFY_SHARING=local` to call the local handler with the configured dev or local Supabase database.
