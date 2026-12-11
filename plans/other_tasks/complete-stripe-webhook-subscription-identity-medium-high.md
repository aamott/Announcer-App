# Keep Stripe webhooks scoped to the current subscription

The customer ID survives a downgrade and can own a replacement subscription. The webhook now ignores events for a different subscription and checks the observed subscription ID again when updating the mirror.

- Subscription events can attach a nonterminal subscription to an empty mirror after reading current state from Stripe. Checkout still records its subscription ID and invoices reconcile the tracked subscription.
- Tests cover current cancellation, delayed cancellation after replacement, a concurrent replacement, failed Stripe reads, and replay.
