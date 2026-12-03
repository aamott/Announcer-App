# Story: Stripe webhook — signed route + idempotent handlers

- **Epic:** `plans/pending-phase1-hardening-medium.md`
- **Difficulty:** small (was medium — implementation landed upstream; only
  verification coverage remains)
- **Urgency:** high (ops gate — required before real billing traffic)

## Implementation status

**Implemented upstream** (`apps/api/src/webhook.ts`, merged in the
security-hardening branch): signed `POST /billing/webhook` route verifying the
Stripe signature, failing closed when `STRIPE_WEBHOOK_SECRET` is unset.
`DEPLOYMENT.md` documents endpoint + secret provisioning. Unit tests pass (15).

**Design decision (revised):** handlers use *state reconciliation* — re-retrieve
the object from Stripe and write current state — rather than a dedupe event-ID
table. Replays and out-of-order events converge to the same state, so the table
is unnecessary. This supersedes the original dedupe-table spec; it is the better
design and the spec now reflects it (see `plans/features/billing-payg.md`).

## Remaining work

- [ ] `verify:billing-api` integration coverage for the webhook path
  (signed event → subscription mirror updated; replayed event → no-op)

## Acceptance

- [x] Signed webhook route verifies Stripe signature; fails closed without secret
- [x] Handlers idempotent via state reconciliation (replayed events are no-ops)
- [x] `DEPLOYMENT.md` documents endpoint + secret provisioning
- [x] Living spec updated: `plans/features/billing-payg.md`
- [ ] `verify:billing-api` covers the webhook path
- `npm run typecheck && npm run lint && npm run test:run` green
