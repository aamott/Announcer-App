# Billing — Tiers & Usage

Stripe is billing source of truth. Supabase/usage_events data is informational.

The runtime loads the subscription with widget metadata, then checks the owner’s current-period usage before querying published announcements. If the join fails, the runtime can read metadata and billing separately so a billing failure still allows serving.

## Subscription tiers

| Tier | Monthly price | Included views/month | Widgets | Collaborators | PAYG (1.1 — hidden at launch) |
| --- | --: | --: | --- | --- | --- |
| Free | $0 | 1,000 | 1 | 1 | No — hard-capped |
| Standard | $10 | 25,000 | 5 | 5 | Opt-in after included views |
| Premium | $20 | 100,000 | 10 | Unlimited | Opt-in after included views |

Pricing math uses the planned $0.50/1k-view PAYG rate as the retail anchor: Standard's included rate is $10/25k = $0.40/1k (20% off PAYG), and Premium's is $20/100k = $0.20/1k (60% off PAYG). This creates a volume ladder without letting PAYG begin before the included allowance. For the Free tier, use a conservative planning cost ceiling of $0.02/1k served views (far above the direct Workers request/CPU cost envelope, leaving room for database egress/storage amplification) and a conservative 3% free-to-paid conversion. Per 1,000 signups that is 30 paid accounts; an even Standard/Premium split yields $450 MRR, while 970 fully consumed free allowances cost at most $19.40/month in marginal serving cost under that ceiling. Re-check real cost and conversion before raising Free beyond 1,000 views.

Owned-widget caps count every live owned widget in any customer lifecycle state, including drafts and archived widgets. Soft-deleted tombstones (`deleted_at` set) do not count toward the cap because they are hidden and customer-immutable; this accounting is intentional pending any future product change. The cap is enforced authoritatively at the database layer because widget creation is a direct browser write — see `features/database.md`.

Paid-tier entitlements apply while Stripe confirms payment or retries a failed renewal (`past_due`). Stripe `unpaid` maps to `incomplete`, so paid capacity ends when Stripe stops retrying and marks it unpaid or canceled. `canceled` and `incomplete` rows have Free quotas and included usage. An unpaid initial Checkout grants no paid capacity even if a delayed payment method has already activated the subscription in Stripe.

## Included usage

Each tier includes the monthly view allowance in the table above (constants in `packages/types`). Entitled paid subscriptions measure usage from the mirrored Stripe period start. Free-effective accounts have no renewing Stripe period, so their usage month resets at the current UTC calendar-month boundary; never treat a missing period as all-time usage. At launch, while PAYG is not active for the account, usage already at the allowance restricts the next billable serve. This allowance boundary is independent of the owner-set money spending cap; either boundary can restrict serving. When PAYG is active (release 1.1), paid-tier views beyond the allowance may serve as opt-in overage subject to the money cap; Free remains hard-capped.

## Billable view

Counts when: an active widget content payload request reaches the runtime and is served (not entirely satisfied by the browser cache). The server cannot verify client-side render success — "served active payload = billable" is the honest definition. Draft, archived, and soft-deleted widgets serve only lifecycle-unavailable responses and are never billable; fraud-filtered and serving-restricted responses are also unbillable.

## Ownership transfer attribution

Widget ownership determines which account's subscription, included-view allowance, PAYG state, spending cap, and tier quotas govern serving. When ownership transfer commits, future usage billing and serving-limit responsibility move to the new owner; their plan and spending controls apply immediately. Stripe subscriptions themselves remain account-level and are never moved by widget transfer.

## Restricted widget state

At either serving boundary (included-view allowance while PAYG is inactive, or the owner-set money spending cap): do not serve additional billable content and do not count the view. The widget disappears by default so visitors never see billing problems; owners can opt into public `restrictedMessage` copy. Billing state is never exposed otherwise. A restricted active response may still record browser-embed first-serve evidence when the request passes the embed-origin check, but never usage. Enforcement is **best-effort, not a hard guarantee**: it deliberately fails open when billing data cannot be loaded (availability tradeoff — see `architecture.md`). Product copy must not promise a hard cap.

## Implementation

Pure decisions in `packages/billing`; Stripe SDK wrapper in `packages/billing/src/stripe.ts` (used by `apps/api`, incl. the webhook route). Dashboard analytics must not drive billing. Subscriptions are explicitly created in classic billing mode to preserve existing proration/invoice behavior; flexible mode is out of scope pending a separately validated migration.

Paid tier changes resolve both active Stripe lookup keys in one request and validate each price's terms. Billing mutations use the committed subscription row returned by the write to build the response, then query period usage once. A concurrent downgrade reconciled by a webhook uses the row read to verify that cancellation. Stripe's missing-subscription 404 allows a downgrade to clear the same observed mirror identity. Other cancellation errors propagate.

First purchases use hosted Checkout. The subscription row holds one 45-minute reservation with a fixed tier, price, and expiry. The first concurrent request wins, and retries for that tier resume its session with the same Stripe key. Expired attempts reconcile Stripe's session and any remaining subscription before another checkout can open. A paid Checkout event attaches a new subscription only when the customer and reservation still match. If Stripe shows an unexpected live subscription, checkout stops and logs IDs for operator reconciliation.

The runtime and Billing status read the same committed usage total, through one service-role RPC across currently owned widgets. The query uses UTC daily totals plus raw events for a partial opening day when needed. Events are recorded asynchronously, so concurrent serves can still pass a cap check before their views commit.

## Launch billing UI

The dashboard billing page is a cost-control console: current-period accrued estimate, spending-cap meter, usage, spending-cap controls, and plan selection. At launch, PAYG is invisible (see `features/billing-payg.md`); the user-adjustable spending cap is the exposed money-cost control, while the included allowance is shown as the serving limit. Copy honesty: cap enforcement is best-effort and fails open, never a guarantee; accrued figures are informational estimates and Stripe determines final charges. On the Free plan there are no monthly charges, so the spending-controls section says there is nothing to cap.

The dashboard starts initial checkout, preserves the existing paid-plan change flow, and opens the account's Stripe Portal for invoices and payment-method changes. The return page loads billing status once and lets the user refresh if Stripe confirmation is pending. Payment recovery stays visible while Stripe reports a payment problem. Hosted purchases and Portal access require the deployment's billing configuration switch.

## Related

PAYG, caps, thresholds: `features/billing-payg.md`

## Required tests

Unit: usage calculations, allowance/money-cap composition, spending caps. Integration: Stripe reporting, threshold billing, runtime serving restriction.
