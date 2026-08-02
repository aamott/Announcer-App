# Billing — Tiers & Usage

Stripe is billing source of truth. Supabase/usage_events data is informational.

## Subscription tiers

| Tier | Widgets | Collaborators | PAYG |
|------|---------|---------------|------|
| Free | 2 | 1 | No |
| Standard | 5 | 5 | Yes |
| Premium | 10 | Unlimited | Yes |

## Included usage

Each tier includes a monthly view allowance (configurable constants in `packages/types`).

## Billable view

Counts when: widget loads successfully, data delivered, request not entirely from
browser cache.

## Restricted widget state

At spending cap: display unavailable message; do not serve additional billable content.

## Implementation

Pure decisions in `packages/billing`. Stripe side effects in `apps/api`.
Dashboard analytics must not drive billing.

## Related

PAYG, caps, thresholds: `features/billing-payg.md`

## Required tests

Unit: usage calculations, spending caps. Integration: Stripe reporting, threshold billing.
