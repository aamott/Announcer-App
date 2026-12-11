# Keep Stripe webhooks scoped to the current subscription

The customer ID survives a downgrade and can own a replacement subscription. A delayed cancellation for the previous subscription can therefore clear the replacement's paid tier, PAYG state, and subscription ID.

- Scope reconciliation to the subscription that the mirror currently tracks and condition the write on the value observed during the read.
- Define when a webhook may attach a subscription to a mirror with no subscription ID. Preserve checkout confirmation without letting an old event reattach retired state.
- Verify that a delayed cancellation leaves a replacement subscription intact, a current cancellation still downgrades, and retries remain idempotent.
