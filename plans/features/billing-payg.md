# Billing — PAYG, Caps & Thresholds

See [billing tiers and cost assumptions](billing.md) and [production activation gates](../../DEPLOYMENT.md#production-stripe-activation-gates).

## Opt-in and accrual

PAYG is off by default. An owner with an active Standard or Premium subscription can confirm the tier's published overage rate and a before-tax spending cap greater than the plan price. The signed-in dashboard displays the rate from the API. The API and widget runtime both require `PAYG_ACTIVATED=true`. Existing sandbox opt-ins from before these terms are reset by the migration.

After the account exhausts its included allowance, the runtime marks each fraud-screened view on an approved embed website with the active cycle ID. A widget without approved websites stops at the included allowance for its owner. The database attributes the view to the widget owner at serve time and only increments that owner's consenting cycle. This keeps earlier views, past owners' views, and best-effort outage responses out of the charge. A cap applies to the plan price plus recorded overage, rounded to whole cents. Parallel requests may serve before their usage commits. The ledger bounds the amount charged even when serving briefly exceeds the cap.

An owner can raise the cap or lower it to no less than current accrued spend. Opting out stops new overage while preserving any amount already accrued. Paid-tier changes require turning PAYG off first. When the plan changes within a period that already had PAYG, the new plan can opt back in after renewal. A failed renewal retains the paid tier's included allowance during Stripe's dunning window and pauses new PAYG accrual.

## Notifications

The Billing page shows 80%, 90%, and 100% cap states. The scheduled worker sends the highest newly reached threshold per cycle through the durable notification pipeline. It skips lower thresholds crossed between runs. At 100%, the runtime restricts serving until the next billing period or a cap increase. An account without PAYG can also set an independent cap for flat-plan serving.

## Invoices

The scheduled API worker claims accrued unbilled overage once it reaches $5. It creates a standalone Stripe draft, attaches exactly one PAYG line, finalizes it, and attempts the payment. When Stripe creates the draft renewal invoice, the signed `invoice.created` webhook claims the closing cycle and adds its outstanding line before Stripe finalizes it. Ending a subscription without renewal waives any remaining overage below $5.

A cycle reservation stores the operation key and amount before the first Stripe call. Threshold and renewal operations share it and cannot both claim the same spend. Successful writes advance the local billed amount. A lost response retries the same amount and Stripe keys for up to 20 hours. Older unresolved operations require operator reconciliation against Stripe before further billing for that cycle. Stripe invoices and payment state remain authoritative.

## Verification

- `npm run verify:payg` checks the Stripe invoice adapter and usage harness.
- `npm run verify:billing-api` checks billing endpoints and subscription controls.
- `VERIFY_PAYG_LIVE=deployed npm run verify:billing-api -- payg-live.integration` exercises both paid tiers with disposable hosted dev users, Stripe Test Clocks, real draft renewal webhooks, concurrent usage writes and cap enforcement on the deployed widget runtime. `local` uses local Supabase and signed copies of the Stripe test renewal events.
