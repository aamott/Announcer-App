# Task: Separate Stripe environments and tune launch pricing

- **Difficulty:** medium
- **Urgency:** high — environment isolation prevents cross-environment billing noise

## Outcome

- Launch pricing is Free `$0` / 1 widget / 1 collaborator / 1,000 included monthly views; Standard `$10` / 25,000 included views; Premium `$20` / 100,000 included views. The paid allowances are explicit volume discounts against the planned `$0.50`/1k-view PAYG rate.
- Runtime billing code resolves Stripe prices read-only by lookup key. Product/price provisioning is a separate setup-key operation that can replace immutable prices and archive superseded amounts.
- Hosted development uses the separate `aamott sandbox` Stripe sandbox; production-test uses `aamott`. Each sandbox has its own AnnounceIt products/prices, restricted runtime key, and exactly one enabled webhook endpoint. The superseded production-test endpoint that pointed at dev was deleted.
- The dev Supabase project has the Free=1-widget quota migration. Production promotion still needs the normal migration path: the production dry-run also contained earlier pending migrations, so this task did not use `db push` to apply them blindly.
- Payment Methods write is a temporary test-sandbox permission for the prototype auto-test-card path only. `plan:billing-self-service` must replace that path with hosted Checkout/Elements and remove the permission before live mode.

## Verification

- `npm run verify` clean.
- `npm run verify:payg -- --reporter=dot`: 6/6 passed against the dev sandbox.
- `npm run verify:billing-api -- --reporter=dot`: 26/26 passed against the dev sandbox after resetting the integration fixture's stale cross-sandbox Stripe references.
- Hosted dev API subscription flow verified end-to-end: status `200`, upgrade to Premium `200`, restore to Standard `200`.
- A real dev-sandbox webhook delivery to the hosted dev Worker returned `200` with no exceptions.
