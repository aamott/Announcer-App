# Story: Roll out live Stripe Checkout

- **Epic:** `plan:launch-readiness`
- **Difficulty:** medium
- **Priority:** P0 — 1.0 paid launch
- **Blocked on:** Stripe activating live payments after business verification and the owner provisioning live credentials
- **Depends on:** `plan:billing-self-service`, `plan:concurrent-paid-subscription-creation`, `plan:remove-payment-method-key-access`

## Before enabling Checkout

- [ ] Confirm Stripe shows live payments active. Reuse a valid, correctly scoped restricted live key for the same account if one exists. If the existing key is a sandbox key, create a separate restricted live key. Set the production API Worker secrets using the live runtime key and the live endpoint’s signing secret. [Stripe API keys](https://docs.stripe.com/keys#switch-to-live-mode)
- [ ] Follow the [production Stripe activation gates](../../DEPLOYMENT.md#production-stripe-activation-gates). Verify the active live monthly USD prices `announceit_standard_monthly` ($10) and `announceit_premium_monthly` ($20). Provision any missing live prices in Stripe because the repo setup script is sandbox-only. Review the live Portal configuration and webhook event list, and confirm the production migrations are applied.
- [ ] Check production subscription records for Stripe customer or subscription IDs from the production-test sandbox. If any exist, reconcile those rows with the owner before switching modes so Checkout can create live customers.
- [ ] Verify a signed delivery to production from the live Stripe endpoint using a no-charge event. Confirm development Checkout, Portal, and renewal recovery evidence with the dev sandbox. Verify that production sends a real account email to an internal address.
- [ ] Agree with the owner on an internal live buyer and the approved charge and cleanup for the first paid transaction.

## Rollout

1. Promote `HOSTED_BILLING_ENABLED=true` through `develop` to `main` after the gates pass. Keep production `PAYG_ACTIVATED=false` in both Workers. Schedule PAYG under `plan:release-1.1-payg` after its separate cost and reconciliation checks.
2. Complete the approved live Checkout. Verify one Stripe subscription, correct dashboard entitlement, a successful signed webhook delivery, and access to invoices and card updates via the Portal. Check for webhook failures, duplicate subscriptions, and entitlement mismatches before inviting paid users.
3. If any of those checks fails, turn off `HOSTED_BILLING_ENABLED`. This closes both Checkout and Portal. Keep the webhook and its live credentials in place to reconcile existing subscriptions and handle any outstanding charges or card changes with the owner through Stripe.

Record the verification date, deployed version, Stripe delivery event IDs, and smoke-test results here before marking the story complete. Keep credentials and customer details out of the record. `plan:pilot-callout-widget` can proceed in hosted development while live activation is pending.
