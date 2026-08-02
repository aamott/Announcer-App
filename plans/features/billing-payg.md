# Billing — PAYG, Caps & Thresholds

Principles and tiers: `features/billing.md`.

## PAYG

Disabled by default. User must: enable PAYG → configure spending cap → confirm.

## Spending cap

User-defined max monthly spend. Includes subscription fees + PAYG charges.

## Notifications

| Threshold | Action |
|-----------|--------|
| 80% | Email + dashboard warning |
| 90% | Email + dashboard warning |
| 100% | Disable additional billable usage |

## Threshold billing

Reduce unpaid balances. **Threshold: $5.00** — create, finalize, attempt payment.
Remaining usage below threshold bills at subscription renewal.

## Stripe events to track

Subscription created/changed, payment succeeded/failed, usage reported, invoice finalized.

Webhook route optional follow-up — see `OPEN_ITEMS.md`.

## Billing test harness

Required. Simulate 10, 100, 1000, 10000 views without real traffic.
Scripts: `npm run verify:payg`, `npm run verify:billing-api`, `npm run verify:billing-e2e`.

## E2E critical paths

Signup, subscription, usage generation, threshold invoice, spending cap enforcement.

## Required tests

Unit: usage calc, caps, threshold transitions, restricted state.
Integration: Stripe reporting + threshold billing.
