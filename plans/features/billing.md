# Billing — Tiers & Usage

Stripe is billing source of truth. Supabase/usage_events data is informational.

The runtime loads the subscription with widget metadata, then checks the owner’s current-period usage before querying published announcements. If the join fails, the runtime can read metadata and billing separately so a billing failure still allows serving.

## Subscription tiers

| Tier | Monthly price | Included views/month | Widgets | Collaborators | PAYG (1.1 — hidden at launch) |
| --- | --: | --: | --- | --- | --- |
| Free | $0 | 1,000 | 1 | 1 | No — hard-capped |
| Standard | $10 | 25,000 | 5 | 5 | $0.75/1k views, opt-in after included views |
| Premium | $20 | 100,000 | 10 | Unlimited | $0.50/1k views, opt-in after included views |

### PAYG margin model (modeled; not activation approval)

Included-view prices are Standard $10/25k = $0.40/1k and Premium $20/100k = $0.20/1k. PAYG rates of $0.75 and $0.50 per 1k respectively remain above each tier's included rate. Rates and provider prices below are USD; official prices checked 2026-12-13.

| Cost input | Conservative model per 1,000 billable views | Basis |
| --- | --: | --- |
| Supabase uncached egress | $0.02359 | Assume a **256 KiB full cold response envelope per view**, including widget/config plus up to the validated include-up-to maximum of 25 feed rows and JSON metadata: 1,000 × 262,144 bytes × $0.09/GB. Pro includes 250 GB egress before overage; this model charges every byte at overage price to avoid relying on unused quota. [Supabase pricing](https://supabase.com/pricing), [egress rates](https://supabase.com/docs/guides/platform/manage-your-usage/egress) |
| Cloudflare Workers | $0.00100 | Assume 2 billable Worker requests per view at 10 ms CPU each, charged at $0.30/million requests and $0.02/million CPU-ms, with all usage priced as overage. Paid includes 10 million requests and 30 million CPU-ms; fixed plan is $5/month. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) |
| Raw usage-event storage | $0.000094/month | Assume 500 bytes per indexed event and 45-day retention: 1,500 retained rows per 1,000 monthly views × 500 bytes × $0.125/GB-month. Pro includes 8 GB database disk; Free includes 500 MB. Additional disk is $0.125/GB-month. [Supabase pricing](https://supabase.com/pricing) |
| **Modeled marginal serving + storage** | **$0.02469** | Adds the rows above. This assumes every view is a cold read, no provider quota remains, and bounded retention is active. |

The local maximum-size fixture serialized a 205,948-byte feed and 41,184 bytes of widget metadata. It returned 25 items, each within the 8,064-byte encoded text budget. Visible-at-once and client-side browsing do not increase payload row count, network requests, or billable views. Subscription and usage fields fit in the remaining headroom. A local sample of 10,000 raw events with production-shaped indexes allocated 261 bytes per event, including indexes. The cost model retains 500 bytes per event for bloat and index headroom. The batched retention job starts pruning after 45 days; sustained volume above its production throughput of 120,000 events/day requires a larger cleanup batch or cadence. Supabase Pro is $25/month for the first project and Cloudflare Workers Paid is $5/month. [Supabase plans](https://supabase.com/pricing), [Cloudflare Workers plans](https://developers.cloudflare.com/workers/platform/pricing/).

For an absolute check, one million PAYG views produce $750 on Standard or $500 on Premium. Allow 4.0% variable fees (2.9% domestic card processing, 0.7% Billing and 0.4% paid invoicing) plus as much as 6% fixed card fees ($0.30 for each $5 threshold collection). At $24.69 in serving and storage, contribution is at least $650.31 on Standard or $425.31 on Premium under these assumptions. Renewal remainders share the subscription payment. These figures exclude shared fixed costs, taxes, refunds, disputes, failed-payment losses and abuse. Confirm the live account's fee schedule before activation. [Stripe US pricing](https://stripe.com/pricing?locale=en-US), [Stripe Billing pricing](https://stripe.com/billing/pricing).

Conditional free-conversion case: if 1,000 accounts remain active for a month, 3% convert evenly to 15 Standard and 15 Premium, and everyone consumes their full allowance, subscriptions yield $450 MRR. The 970 Free accounts consume 970k views; paid allowances add 1.875m, for 2.845m total. At the modeled worst-case unit costs, serving/storage is about $70.23; domestic-card, Billing, and paid-invoice fees on the 30 subscriptions are about $27; $25 Supabase Pro + $5 Workers Paid fixed plans bring modeled monthly costs to about $127, leaving about $323 before the exclusions above. The assumed 45-day raw-event footprint is about 2.13 GB at 500 bytes/event: within Pro's 8 GB disk allowance but above Free's 500 MB. Under the same assumptions, break-even conversion is about 0.44% for 1,000 active accounts; this is conditional math, not an observed conversion rate. [Stripe card pricing](https://stripe.com/pricing?locale=en-US).

The margin remains positive at unlimited billed views only under these bounded per-view assumptions. Unpaid traffic, abuse, failed-open billing checks, larger responses, or unbounded storage can still create losses. Keep `PAYG_ACTIVATED` off until response-size and storage measurements, pricing validation, and live hosted-dev tests pass; never describe the spending cap as a hard guarantee.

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

Stripe reconciliation checks the subscription identity and database revision observed before reading Stripe. A concurrent write to the same subscription requires fresh reads of both the mirror and Stripe before retrying. Events for a detached or replaced subscription leave the replacement untouched. Webhook conflicts that exhaust retries return a retriable error. Rejected webhook signatures log a fixed diagnostic without the request payload or signature.

First purchases use hosted Checkout. The subscription row holds one 45-minute reservation with a fixed tier, price, and expiry. The first concurrent request wins, and retries for that tier resume its session with the same Stripe key. Expired attempts reconcile Stripe's session and any remaining subscription before another checkout can open. A paid Checkout event attaches a new subscription only when the customer and reservation still match. If Stripe shows an unexpected live subscription, checkout stops and logs IDs for operator reconciliation.

The runtime and Billing status read committed usage through the same owner-attributed, service-role RPC. The query uses UTC daily totals plus raw events for a partial opening day when needed. Events are recorded asynchronously, so concurrent serves can still pass a cap check before their views commit.

## Launch billing UI

The dashboard billing page is a cost-control console: current-period accrued estimate, spending-cap meter, usage, spending-cap controls, and plan selection. At launch, PAYG is invisible (see `features/billing-payg.md`); the user-adjustable spending cap is the exposed money-cost control, while the included allowance is shown as the serving limit. Copy honesty: cap enforcement is best-effort and fails open, never a guarantee; accrued figures are informational estimates and Stripe determines final charges. On the Free plan there are no monthly charges, so the spending-controls section says there is nothing to cap.

The dashboard starts initial checkout, preserves the existing paid-plan change flow, and opens the account's Stripe Portal for invoices and payment-method changes. The return page loads billing status once and lets the user refresh if Stripe confirmation is pending. Payment recovery stays visible while Stripe reports a payment problem. Hosted purchases and Portal access require the deployment's billing configuration switch.

## Related

PAYG, caps, thresholds: `features/billing-payg.md`

## Required tests

Unit: usage calculations, allowance/money-cap composition, spending caps. Integration: Stripe reporting, threshold billing, runtime serving restriction.
