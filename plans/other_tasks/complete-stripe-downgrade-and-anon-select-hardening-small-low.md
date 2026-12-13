# Harden free downgrade and anonymous read privileges

- **Difficulty:** small
- **Urgency:** low
- **Source:** 2026-12-09 review triage

## Problem

Downgrading to Free unconditionally cancels the mirrored Stripe subscription. If that subscription no longer exists or is no longer cancelable because it changed outside the webhook-reconciled state, the user cannot complete the local reset to Free. Separately, Supabase's broad default grants still leave table-level `SELECT` for `anon` on private tables. RLS denies the rows, but the privilege layer does not match the intended boundary.

The announcement column-narrowing half of the original finding is already fixed by `20261212070030_narrow_announcement_update_privileges.sql`.

## Scope

- Make downgrade-to-Free idempotent only for a mirrored subscription that is already missing/canceled in Stripe; do not swallow unrelated Stripe/API failures.
- Add a migration revoking `SELECT` on `users`, `subscriptions`, `audit_logs`, `notifications`, `usage_events`, and `widget_collaborators` from `anon`; leave authenticated reads, RLS, and service-role behavior unchanged.
- Extend database privilege verification so this cannot regress.

## Acceptance

- A user can return to Free when the mirrored Stripe subscription is already gone, while network/permission/Stripe errors still fail loudly.
- Anonymous clients hold no table-level read privilege on the listed private tables.
- `npm run verify` and relevant billing/database checks pass.

## Implementation

- Stripe test mode confirmed that repeating cancellation returns `StripeInvalidRequestError` with status 404 and code `resource_missing`. Only this result lets the worker continue to the existing conditional mirror update.
- The grants migration removes anonymous SELECT on private application tables, and `npm run db:verify` checks effective privileges.
