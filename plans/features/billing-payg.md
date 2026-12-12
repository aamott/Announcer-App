# Billing — PAYG, Caps & Thresholds

Principles and tiers: `features/billing.md`.

## PAYG — POSTPONED to release 1.1

**Launch model: flat tiers + monthly view-allowance serving caps** (restricted state at the allowance while PAYG is inactive). PAYG is the first post-launch release — see `plan:release-1.1-payg`. While PAYG is not enabled for an account, allowance exhaustion restricts serving; once PAYG is validly enabled, overage views may serve and accrue subject to the money spending cap. Enforcement remains best-effort and fails open when billing data cannot load. Design below is the target 1.1 spec; metering (`usage_events`) already records from day one so 1.1 is a small delta.

**Launch UI (decision 4, ruled):** PAYG is simply not visible — no controls, no estimate rows, no copy, no upsell. The dashboard hides every PAYG element behind the single `PAYG_CONTROLS_VISIBLE` seam in `apps/dashboard/src/billing/billingCopy.ts`; the spending-cap controls (cap row, adjust sheet) ship as an independent cost-control boundary alongside the launch view-allowance cap. Reactivation (`plan:payg-execution-loop`) flips the flag and restores the PAYG mentions marked in that file.

The API and widget runtime both require `PAYG_ACTIVATED=true` before honoring account opt-ins. With the switch off, the API rejects new enablement and the widget applies the included allowance even if a stored mirror says PAYG is enabled. Spending cap changes and opt-outs remain available.

When 1.1 ships: disabled by default. User must: enable PAYG → configure spending cap → confirm.

## Spending cap

User-defined max monthly spend. Includes subscription fees + PAYG charges. This money cap is independent of the included-view allowance boundary; either cap can restrict serving first.

## Notifications

| Threshold | Action                            |
| --------- | --------------------------------- |
| 80%       | Email + dashboard warning         |
| 90%       | Email + dashboard warning         |
| 100%      | Disable additional billable usage |

## Threshold billing

Reduce unpaid balances. **Threshold: $5.00** — create, finalize, attempt payment. Remaining usage below threshold bills at subscription renewal.

## Stripe events to track

Subscription created/changed, payment succeeded/failed, usage reported, invoice finalized.

The production webhook (`apps/api/src/webhook.ts`) refreshes subscription state from Stripe and conditions the mirror write on the subscription ID it read. Events for a retired ID leave its replacement intact. Subscription events can attach a nonterminal subscription to an empty mirror using fresh Stripe state. Invoices reconcile subscriptions already tracked by the mirror. Failed reads return an error so Stripe retries the delivery.

**Open gap (the 1.1 work):** nothing executes the usage-reporting/threshold-billing loop yet (no cron trigger). Tracked in `plan:payg-execution-loop`.

## Billing test harness

Required. Simulate 10, 100, 1000, 10000 views without real traffic. Scripts: `npm run verify:payg`, `npm run verify:billing-api`, `npm run verify:billing-e2e`.

## E2E critical paths

Signup, subscription, usage generation, threshold invoice, spending cap enforcement.

## Required tests

Unit: usage calc, caps, threshold transitions, restricted state. Integration: Stripe reporting + threshold billing.
