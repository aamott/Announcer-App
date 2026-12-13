# Make collaboration notification delivery durable

- **Difficulty:** medium
- **Urgency:** med
- **Source:** 2026-12-09 review triage

## Problem

`notifyPostCommit` swallows notification-pipeline failures after a collaborator mutation commits. The inviter receives a successful response and sees a normal pending invitation even when no invitation notification row was persisted or sent. A transient worker log is the only signal.

## Scope

- Design the delivery boundary explicitly: write the notification/outbox obligation atomically with the collaboration mutation where possible, or persist a retryable obligation before committing the user-visible mutation.
- Define retry/reconciliation and alertable failure behavior without making a committed collaboration write look like it never happened.
- Cover existing legacy collaborator paths and coordinate the contract with `plan:invitation-backend` rather than creating two delivery models.
- Keep email content/recipient behavior unchanged; this is a durability boundary fix.

## Implementation

- The legacy collaboration RPC commits the membership or ownership change, audit entry, and required email reservations together. It checks the widget and membership snapshot under lock.
- The worker sends the reserved first attempts immediately. The existing hourly job recovers interrupted deliveries and retries failed sends. Each real transition gets its own reservation, while concurrent replays of the same transition do not.
- The invitation backend uses the same transactional reservation contract.

## Acceptance

- No successful collaboration mutation can lose its required invitation/lifecycle notification obligation silently.
- Transient notification creation/delivery failures are retryable and observable beyond a transient `console.error`.
- Concurrency/idempotency tests cover retries after partial failure.
- `plans/features/email.md` and, if the schema changes, `plans/features/database.md` document the durable contract.
- `npm run verify` and `npm run verify:email` pass where environment permits.
