# Scripts (`scripts`)

## Scope / Purpose

Operational scripts for database migrations, schema RLS verification, live test data provisioning, and Stripe API/price setup.

## Commands

- **Run migrations**: `npm run db:migrate`
- **Verify schema RLS**: `npm run db:verify`
- **Provision test data**: `node --env-file=.env scripts/seed-test-data.mjs`
- **Check Stripe connectivity**: `node --env-file=.env scripts/stripe-check.mjs`
- **Setup Stripe prices**: `node --env-file=.env scripts/stripe-setup.mjs`
- **Install pre-push gate**: `cp scripts/pre-push.sh .git/hooks/pre-push`
- **Lint doc cross-references**: `npm run lint:docs` (also runs as part of `npm run lint`)

## File Map

- `db-migrate.mjs` - Idempotent SQL migration runner applying `supabase/migrations/*.sql`.
- `db-verify.mjs` - Validates table presence, RLS flags, and `audit_logs` immutability.
- `seed-test-data.mjs` - Provisions live entities for integration testing.
- `stripe-check.mjs` - Validates Stripe API secret key & credentials.
- `stripe-setup.mjs` - Idempotently creates test products & prices in Stripe.
- `lint-docs-links.mjs` - Validates markdown links, backtick repo paths, and stable `plan:<slug>` references in all .md files. Inline opt-out: `docs-links-ignore` on the line.
- `pre-push.sh` - Local validation gate (typecheck/lint/tests before pushes to main). Install: `cp scripts/pre-push.sh .git/hooks/pre-push`. Bypass: `--no-verify` or `SKIP_PREPUSH=1`.

Keep this AGENTS.md updated when adding or refactoring files in this directory.
