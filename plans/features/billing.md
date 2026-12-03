# Billing — Tiers & Usage

Stripe is billing source of truth. Supabase/usage_events data is informational.

## Subscription tiers

| Tier     | Widgets | Collaborators | PAYG |
| -------- | ------- | ------------- | ---- |
| Free     | 2       | 1             | No   |
| Standard | 5       | 5             | Yes  |
| Premium  | 10      | Unlimited     | Yes  |

## Included usage

Each tier includes a monthly view allowance (configurable constants in `packages/types`).

## Billable view

Counts when: a payload request reaches the runtime and is served (not entirely
satisfied by the browser cache). The server cannot verify client-side render
success — "served payload = billable" is the honest definition.

## Restricted widget state

At spending cap: do not serve additional billable content. **Target behavior
(decided 2026-12-02): the widget disappears by default** — renders nothing so
visitors never see billing problems; owners can opt into a public unavailable
message. Current implementation still renders "temporarily unavailable" publicly;
the change is part of `plan:embed-ux-contract`.
Enforcement is **best-effort, not a hard guarantee**: it deliberately fails open
when billing data cannot be loaded (availability tradeoff — see `architecture.md`).
Product copy must not promise a hard cap.

## Implementation

Pure decisions in `packages/billing`; Stripe SDK wrapper in
`packages/billing/src/stripe.ts` (used by `apps/api`, incl. the webhook route).
Dashboard analytics must not drive billing.

## Related

PAYG, caps, thresholds: `features/billing-payg.md`

## Required tests

Unit: usage calculations, spending caps. Integration: Stripe reporting, threshold billing.
