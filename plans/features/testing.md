# Testing

Features are not complete until automated tests exist.

## Unit tests

Required for: utility functions, permission checks, usage calculations, analytics calculations.

## Integration tests

Required for: Supabase, Stripe, authentication, permissions.

## End-to-end tests

Playwright: `e2e/` (paths 1–6). Billing harness integration: paths 7–10
(PAYG-specific paths activate at release 1.1).

Required flows: onboarding, widget creation/sharing, announcement publishing,
subscription upgrades. PAYG billing flows are release-1.1 gated
(`plan:release-1.1-payg`), not launch.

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

## Regression policy

Every bug: reproduction test → fix → regression test before closure.

## Test environment

Stripe test cards, simulated usage generation, multiple accounts, role testing.
Offline dashboard tests pin public Supabase/Turnstile env to deterministic
placeholders; live credentials belong only to the `verify:*` integration configs.

## Release gate

No release if billing, permission, E2E, or critical-path tests fail.

## Verification output

`npm run verify` runs formatting, lint/docs links, TypeScript, and unit/integration tests
concurrently. It prints one compact checkpoint line; warnings remain visible. Each check's
output is buffered and reported separately. Failed checks include their full diagnostics,
and independent checks still finish so one failure does not hide others.

## Commands

```bash
npm run verify            # checkpoint labels; warnings and failures only
npm run test:run          # unit + integration (offline)
npm run test:e2e          # Playwright (requires Supabase + dev servers)
npm run verify:*          # live integration scripts
```
