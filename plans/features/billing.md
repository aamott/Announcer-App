# Billing — Tiers & Usage

Stripe is billing source of truth. Supabase/usage_events data is informational.

## Subscription tiers

| Tier     | Widgets | Collaborators | PAYG (1.1 — hidden at launch) |
| -------- | ------- | ------------- | ----------------------------- |
| Free     | 2       | 1             | No                            |
| Standard | 5       | 5             | Yes                           |
| Premium  | 10      | Unlimited     | Yes                           |

Owned-widget caps count every live owned widget in any customer lifecycle state, including drafts and archived widgets. Soft-deleted tombstones (`deleted_at` set) do not count toward the cap because they are hidden and customer-immutable; this accounting is intentional pending any future product change. The cap is enforced authoritatively at the database layer because widget creation is a direct browser write — see `features/database.md`.

Paid-tier entitlements apply only while the mirrored subscription status is `active` or `past_due` (the Stripe dunning grace window). `canceled` and `incomplete` rows are effectively Free for widget/collaborator quotas, included usage, PAYG, and accrued-cost estimates; the mirrored paid tier may remain visible for reconciliation, but it must not grant capacity.

## Included usage

Each tier includes a monthly view allowance (configurable constants in `packages/types`). Entitled paid subscriptions measure usage from the mirrored Stripe period start. Free-effective accounts have no renewing Stripe period, so their usage month resets at the current UTC calendar-month boundary; never treat a missing period as all-time usage. At launch, while PAYG is not active for the account, usage already at the allowance restricts the next billable serve. This allowance boundary is independent of the owner-set money spending cap; either boundary can restrict serving. When PAYG is active (release 1.1), views beyond the allowance may serve as overage subject to the money cap.

## Billable view

Counts when: an active widget content payload request reaches the runtime and is served (not entirely satisfied by the browser cache). The server cannot verify client-side render success — "served active payload = billable" is the honest definition. Draft, archived, and soft-deleted widgets serve only lifecycle-unavailable responses and are never billable; fraud-filtered and serving-restricted responses are also unbillable.

## Ownership transfer attribution

Widget ownership determines which account's subscription, included-view allowance, PAYG state, spending cap, and tier quotas govern serving. When ownership transfer commits, future usage billing and serving-limit responsibility move to the new owner; their plan and spending controls apply immediately. Stripe subscriptions themselves remain account-level and are never moved by widget transfer.

## Restricted widget state

At either serving boundary (included-view allowance while PAYG is inactive, or the owner-set money spending cap): do not serve additional billable content and do not count the view. The widget disappears by default so visitors never see billing problems; owners can opt into public `restrictedMessage` copy. Billing state is never exposed otherwise. A restricted active response may still record browser-embed first-serve evidence when the request passes the embed-origin check, but never usage. Enforcement is **best-effort, not a hard guarantee**: it deliberately fails open when billing data cannot be loaded (availability tradeoff — see `architecture.md`). Product copy must not promise a hard cap.

## Implementation

Pure decisions in `packages/billing`; Stripe SDK wrapper in `packages/billing/src/stripe.ts` (used by `apps/api`, incl. the webhook route). Dashboard analytics must not drive billing. Subscriptions are explicitly created in classic billing mode to preserve existing proration/invoice behavior; flexible mode is out of scope pending a separately validated migration.

The runtime and Billing status read the same committed usage total, through one service-role RPC across currently owned widgets. The query uses UTC daily totals plus raw events for a partial opening day when needed. Events are recorded asynchronously, so concurrent serves can still pass a cap check before their views commit.

## Launch billing UI

The dashboard billing page is a cost-control console: current-period accrued estimate, spending-cap meter, usage, spending-cap controls, and plan selection. At launch, PAYG is invisible (see `features/billing-payg.md`); the user-adjustable spending cap is the exposed money-cost control, while the included allowance is shown as the serving limit. Copy honesty: cap enforcement is best-effort and fails open, never a guarantee; accrued figures are informational estimates and Stripe determines final charges. On the Free plan there are no monthly charges, so the spending-controls section says there is nothing to cap.

## Related

PAYG, caps, thresholds: `features/billing-payg.md`

## Required tests

Unit: usage calculations, allowance/money-cap composition, spending caps. Integration: Stripe reporting, threshold billing, runtime serving restriction.
