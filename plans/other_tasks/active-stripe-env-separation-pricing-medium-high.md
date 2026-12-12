# Task: Separate Stripe environments and tune launch pricing

- **Difficulty:** medium
- **Urgency:** high — environment isolation prevents cross-environment billing noise

## Scope

- Treat the current `aamott` Stripe test account as the production-test sandbox and a separate sandbox as hosted/local development.
- Remove dev webhook delivery from the production-test sandbox once the dev sandbox is configured.
- Tune launch tier constants from the owner-approved pricing model: Free includes 1 widget, 1 collaborator, and 1,000 monthly views; Standard is $10/month; Premium is $20/month. PAYG remains paid-tier-only and activates only after the included allowance.
- Use explicit unit-cost math for included paid allowances and document it in `plans/features/billing.md`.
- Update Stripe price provisioning so lookup keys transfer to replacement prices when amounts change.
- Configure dev/prod Stripe sandbox products, webhook endpoints, and worker secrets without exposing secrets.

## Acceptance

- Disabled legacy webhook endpoints deleted.
- Tier constants, database widget quota helper, tests, Stripe setup script, and living specs agree.
- `npm run verify` passes cleanly.
- Dev and production-test Stripe state is isolated; each worker uses keys/webhooks only for its own sandbox.
- Any manual Dashboard key step is called out explicitly if Stripe CLI/API cannot create the required restricted key.
