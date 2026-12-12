# Story: PAYG execution loop — usage reporting + threshold invoicing

- **Epic:** `plan:release-1.1-payg`
- **Difficulty:** medium
- **Urgency:** medium — first post-launch release

## Goal

Execute the already-built billing machinery in production:

1. **Usage-reporting loop.** `packages/billing/src/stripe.ts` can report usage + threshold-invoice, but nothing invokes it. Add a Cloudflare cron trigger (or scheduled worker invocation) that runs reporting + threshold billing.
2. **PAYG enablement.** Before enabling `PAYG_ACTIVATED` in either worker, audit existing enabled mirrors and confirm that every eligible account has opted in under the release terms. Enable the switch in both workers only after reporting is operational, then expose the dashboard controls.
3. **Cap notifications.** 80/90/100% email dispatch (templates exist in `packages/email`, nothing invokes them) + dashboard warnings.
4. **Renewal-time remainder billing** for usage below the $5 threshold.

## Out of scope

- Subscription checkout/payment-method collection — that ships at launch, see `plan:billing-self-service`

## UI references

`plans/ui-overhaul/mockup/billing-healthy.html`, `plans/ui-overhaul/mockup/billing-warning.html`, and `plans/ui-overhaul/mockup/billing-capped.html` show the PAYG billing and threshold-warning surfaces to reactivate for 1.1. Reconcile their copy and controls with the final 1.1 billing spec before exposing them.

## Acceptance

- Usage reporting executes on a production schedule; $5 threshold invoicing fires
- Retries and overlapping runs submit one logical charge for the same events, including when Stripe succeeds before the local reporting marker commits.
- 80/90/100% cap notifications dispatch by email + dashboard
- PAYG enable UI live; user can enable → configure cap → confirm
- `verify:payg` + `verify:billing-e2e` cover the scheduled path
- Living specs updated: `plans/features/billing-payg.md`, `plans/features/infrastructure.md` (cron), `DEPLOYMENT.md` (ops)
- `npm run typecheck && npm run lint && npm run test:run` green
