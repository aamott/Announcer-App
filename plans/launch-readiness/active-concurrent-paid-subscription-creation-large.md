# Story: Prevent duplicate paid subscriptions during concurrent creation

- **Epic:** `plan:launch-readiness`
- **Difficulty:** large
- **Priority:** P0 — duplicate subscriptions can charge real users

## Problem

Concurrent paid-tier requests can both read a missing Stripe subscription ID, create separate Stripe customers and subscriptions, and overwrite the same local mirror. The losing active subscription can remain untracked and bill the customer; existing webhook identity guards do not reconcile it. A compare-and-swap on the mirror alone cannot undo Stripe side effects.

## Scope

Design and implement durable coordination, idempotency, reconciliation, or an appropriate combination across Stripe and the local billing state. Handle failures with uncertain Stripe outcomes and recovery without assuming a local write proves that no Stripe side effect occurred. Preserve legitimate later resubscriptions and resolve concurrent requests for different tiers deterministically. Coordinate with `plan:billing-self-service` as its checkout flow evolves.

## Implementation

- A Stripe lookup alone leaves a race between reading and creating. A Stripe key alone expires and requires identical request parameters. A separate lock service adds provider calls and infrastructure. The subscription row can instead reserve the account's next step atomically and persist each Stripe request's identity and parameters.
- The first reservation pins the tier, price, Stripe expiry, and configured return URL. Resume requests read the existing session or retry with its stable key during the creation window. A different tier must wait for the first reservation to expire. Initial purchase does not run through the existing paid-plan mutation.
- Save the customer ID before making a payable Checkout session. Store the session ID once known. After the creation window, recover by the reserved reference within that session's Stripe creation window. Verify Stripe has no remaining nonterminal subscription before replacing an expired reservation. Unexpected untracked subscriptions block new purchases and log their IDs for operator reconciliation.
- Only a Stripe-confirmed paid Checkout may attach a checkout-created subscription to an empty mirror. Match the customer and reservation again in the conditional write. A return URL never grants entitlements.

## Acceptance

- Concurrent paid-tier requests cannot leave duplicate billable subscriptions or duplicate charges, including requests for different tiers; the resulting Stripe state and local mirror converge on the intended outcome.
- Ambiguous Stripe responses, interrupted operations, retries, and webhook delivery do not leave an untracked billable subscription; recovery and any operator intervention are explicit and observable.
- A legitimate subsequent resubscription works without reusing an obsolete operation or blocking indefinitely.
- Stripe test-mode integration coverage exercises concurrency, different-tier races, ambiguous responses and retries, and verifies no duplicate charge; relevant billing verification passes.
- Update `plans/features/billing.md` and any other affected living specs to describe the implemented behavior and recovery limits.
