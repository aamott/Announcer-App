# Story: PAYG execution loop — usage reporting + threshold invoicing

- **Epic:** `plans/pending-release-1.1-payg-medium.md`
- **Difficulty:** medium
- **Urgency:** medium — first post-launch release

## Goal

Execute the already-built billing machinery in production:

1. **Usage-reporting loop.** `packages/billing/src/stripe.ts` can report usage +
   threshold-invoice, but nothing invokes it. Add a Cloudflare cron trigger (or
   scheduled worker invocation) that runs reporting + threshold billing.
2. **PAYG enablement.** Un-hide PAYG settings UI; cap configuration already exists.
3. **Cap notifications.** 80/90/100% email dispatch (templates exist in
   `packages/email`, nothing invokes them) + dashboard warnings.
4. **Renewal-time remainder billing** for usage below the $5 threshold.

## Out of scope

- Subscription checkout/payment-method collection — that ships at launch, see
  `plans/launch-readiness/pending-billing-self-service-large.md`

## Acceptance

- Usage reporting executes on a production schedule; $5 threshold invoicing fires
- 80/90/100% cap notifications dispatch by email + dashboard
- PAYG enable UI live; user can enable → configure cap → confirm
- `verify:payg` + `verify:billing-e2e` cover the scheduled path
- Living specs updated: `plans/features/billing-payg.md`,
  `plans/features/infrastructure.md` (cron), `DEPLOYMENT.md` (ops)
- `npm run typecheck && npm run lint && npm run test:run` green
