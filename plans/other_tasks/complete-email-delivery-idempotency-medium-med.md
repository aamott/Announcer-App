# Close email delivery idempotency races

- **Difficulty:** medium
- **Urgency:** med
- **Source:** 2026-12-09 review triage

## Problem

The email orchestrator can duplicate sends in two partial-failure or race paths: transport send succeeds but `markSent` fails, causing the already-delivered row to be marked failed and retried; and concurrent `findByIdempotencyKey`/`create` sequences can both create and send the same logical notification because no atomic uniqueness boundary exists.

## Scope

- Separate transport delivery from persistence of the sent state; never convert a known successful transport send into an ordinary failed row solely because `markSent` failed.
- Design the reconciliation path for sent-but-unmarked rows so retries cannot duplicate user-visible email.
- Make same-key creation atomic inside the documented one-hour idempotency window (database constraint/RPC or an equally strong boundary).
- Preserve genuine repeat transitions outside the idempotency window.
- Automatically retry unresolved sends after the provider window expires. The owner accepted possible duplicates at that point. Use a bounded hourly job and the existing notification rows.

## Acceptance

- Concurrent identical keys produce one logical notification/send.
- A `markSent` persistence failure after transport success is logged/reconcilable without causing a duplicate send.
- Unit/integration tests cover both races and the retry path.
- Schema deploys ahead of the API worker in hosted dev and production.
- `plans/features/email.md` states the final idempotency and partial-failure contract.
- `npm run verify` and `npm run verify:email` pass where environment permits.
