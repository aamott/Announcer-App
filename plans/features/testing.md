# Testing

Features are not complete until automated tests exist.

## Unit tests

Required for: utility functions, permission checks, usage calculations, analytics calculations.

## Integration tests

Required for: Supabase, Stripe, authentication, permissions.

## End-to-end tests

Playwright: `e2e/` (paths 1–6). Billing harness integration: paths 7–10 (PAYG-specific paths activate at release 1.1).

Required flows: onboarding, widget creation/sharing, announcement publishing, subscription upgrades. PAYG billing flows are release-1.1 gated (`plan:release-1.1-payg`), not launch.

## Critical paths (must always pass)

1. User signup
2. Widget creation
3. Announcement publishing
4. Widget rendering
5. Collaborator invitation
6. Ownership transfer
7. Subscription upgrade
8. Spending cap enforcement

Release 1.1 adds: PAYG activation, threshold billing.

Widget-rendering regression coverage must explicitly include legacy `maxItems` migration and count clamping, include-up-to versus visible-at-once payload behavior, keyboard-operable arrows/dots, horizontal card-row browsing, Blog/FAQ expand/collapse, auto-rotate default-off/pause/reduced-motion behavior, mobile keyboard-open visual-viewport layout, preservation of focus/selection/dirty/preview state, and the maximum-payload fixture after layout or browsing markup changes.

## Regression policy

Every bug: reproduction test → fix → regression test before closure.

## Test environment

Stripe test cards, simulated usage generation, multiple accounts, role testing. Offline dashboard tests pin public Supabase/Turnstile env to deterministic placeholders; use live dev credentials only for live integration and browser tests.

### Playwright setup

1. Use local Supabase with current migrations, or an independently verified, dedicated hosted dev project. Copy the Playwright block from `.env.example` into a private root `.env.e2e`. Playwright deliberately does not use root `.env` or the API's `.dev.vars`: either can point elsewhere.
2. Set `SUPABASE_URL` and `VITE_SUPABASE_URL` to the same dev URL, with matching `SUPABASE_ANON_KEY`, `VITE_SUPABASE_ANON_KEY`, and server-only `SUPABASE_SERVICE_ROLE_KEY`. Set `E2E_DEV_SUPABASE_REF` for hosted dev only. The known production project is always rejected, even if its ref is supplied. The E2E run starts its own dashboard, API, and widget runtime on ports 5173, 8787, and 8788.
3. Run `npm run test:e2e`. The preflight runs `scripts/ensure-e2e-users.mjs` automatically, or run `node scripts/ensure-e2e-users.mjs` on its own. It creates the missing owner through Supabase Auth with a confirmed email. Existing accounts are left untouched, including their passwords. `seed.sql` assumes Auth users already exist; it does not provision logins.

The only persistent account needed is `E2E_OWNER_EMAIL` (default `e2e-owner@example.test`) with `E2E_OWNER_PASSWORD` (dev-only default `TestPassword123!`). Override either in `.env.e2e` or the shell. Use an `e2e-*` address at `example.test` or `test.announceit.com`. If an existing account won't sign in, supply its actual password or select a fresh test address; rerunning the script does not reset credentials. Signup and collaboration create their own unique users in the browser; no editor or admin account is pre-provisioned.

The preflight also ensures the `SEEDED_WIDGET_ID` fixture (default `10000000-0000-0000-0000-000000000001`, override with `E2E_WIDGET_ID`): an active announcement widget owned by the E2E owner, marked as previously served so management surfaces are reachable, with representative announcements inserted only when it has none. It never reassigns a widget owned by another account; choose a fresh fixture id if that happens. The creation spec soft-deletes only the widget it created, so repeated runs do not consume the owner's quota.

The public signup spec expects email confirmation to be enabled in dev Supabase Auth. Use a test mail service (such as the local Supabase inbox), not production email credentials.

## Release gate

No release if billing, permission, E2E, or critical-path tests fail.

## Verification output

`npm run verify` starts formatting, ESLint, docs-link lint, contrast, TypeScript, Vitest, and offline Node script tests together. The docs-link scanner tolerates files disappearing while concurrent checks create or delete output. Prettier and ESLint skip only generated Vite config bundles and still check their source configs. The runner prints one checkpoint line, then reports only warnings and failures, grouped in checkpoint order. All checks finish before it exits nonzero for any failure or warning.

## Commands

```bash
npm run verify            # checkpoint labels; warnings and failures only
npm run --silent verify   # also omit npm's own script banner
npm run test:run          # unit + integration (offline)
npm run test:scripts      # offline script tests (verification, docs links, E2E provisioning)
npm run test:e2e          # Playwright (requires dev Supabase in .env.e2e)
npm run verify:*          # live integration scripts
```

The [agent MCP pilot runbook](../../DEPLOYMENT.md#agent-mcp-pilot-hosted-development) covers local SQL assertions, the hosted-dev MCP SDK test, and the supported client configuration.
