# Billing — PAYG, Caps & Thresholds

Principles and tiers: `features/billing.md`.

## PAYG — POSTPONED to release 1.1

**Launch model: flat tiers + hard monthly view caps** (restricted state at cap). PAYG is the first post-launch release — see `plan:release-1.1-payg`. Design below is the target 1.1 spec; metering (`usage_events`) already records from day one so 1.1 is a small delta.

**Launch UI (decision 4, ruled):** PAYG is simply not visible — no controls, no estimate rows, no copy, no upsell. The dashboard hides every PAYG element behind the single `PAYG_CONTROLS_VISIBLE` seam in `apps/dashboard/src/billing/billingCopy.ts`; the spending-cap controls (cap row, adjust sheet) ship because hard caps are the launch model. Reactivation (`plan:payg-execution-loop`) flips the flag and restores the PAYG mentions marked in that file.

When 1.1 ships: disabled by default. User must: enable PAYG → configure spending cap → confirm.

## Spending cap

User-defined max monthly spend. Includes subscription fees + PAYG charges.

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

Webhook route: implemented (`apps/api/src/webhook.ts`) and **required** for production — without it, cancellations/payment failures never reconcile. Handlers use state reconciliation (re-retrieve object, write current state), so replays and out-of-order events are safe without a dedupe table.

**Open gap (the 1.1 work):** nothing executes the usage-reporting/threshold-billing loop yet (no cron trigger). Tracked in `plan:payg-execution-loop`.

## Billing test harness

Required. Simulate 10, 100, 1000, 10000 views without real traffic. Scripts: `npm run verify:payg`, `npm run verify:billing-api`, `npm run verify:billing-e2e`.

## E2E critical paths

Signup, subscription, usage generation, threshold invoice, spending cap enforcement.

## Required tests

Unit: usage calc, caps, threshold transitions, restricted state. Integration: Stripe reporting + threshold billing.
