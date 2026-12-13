# Reduce routine Worker and billing work

- Batch both active Stripe price lookups and validate each result by key and terms. Cover reordered, missing, and outdated prices.
- Use the committed subscription row for the billing mutation response. Preserve the webhook race check and cover exact database request counts.
- Schedule embed evidence only when it can still be recorded and skip usage tasks for fraud-screened views. Cover the established-widget and screened paths at the Worker entry point.

See `plans/features/billing.md` and `plans/features/infrastructure.md`.
