# Story: Remove temporary Payment Methods key access

- **Epic:** `plan:launch-readiness`
- **Difficulty:** small
- **Priority:** P0 — release gate for least-privilege Stripe keys
- **Depends on:** `plan:billing-self-service`

## Problem

The prototype subscription flow auto-attaches Stripe's synthetic test card so test subscriptions activate immediately. That requires temporary Payment Methods write permission on test-sandbox runtime keys. Production must use hosted Stripe Checkout/Elements and the Customer Portal instead; runtime keys must never collect, attach, or update payment methods directly.

## Scope

- Remove the runtime dependency on `paymentMethods.attach` after hosted checkout/portal flows replace the prototype shortcut.
- Keep any test-card helper limited to explicit local/integration test use rather than deployed runtime behavior.
- Remove Payment Methods write from dev and production-test runtime keys once checkout verification passes; never grant it to live runtime keys.
- Update `DEPLOYMENT.md` key-permission instructions and run billing verification.

## Acceptance

- Deployed runtime code can complete subscription signup and payment-method updates without Payment Methods write.
- Dev and production-test runtime keys have Payment Methods set to None after migration; live keys are created without it.
- `plans/features/billing.md` and `DEPLOYMENT.md` describe the final hosted-payment boundary.
- `verify:billing-api` and `verify:billing-e2e` pass through the hosted-checkout-backed flow.
