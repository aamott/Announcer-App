# Email & Notifications

Provider: Resend. Package: `packages/email`. API dispatch: `apps/api/src/email.ts`.

Supabase Auth sends signup verification and password-reset email directly through its SMTP configuration. Local Auth routes messages to Mailpit; hosted Auth SMTP is configured independently from the Resend API transport used by the API worker.

## MVP notifications

**Account:** email verification, password reset

**Billing:** 80% budget warning, 90% budget warning, payment failure

**Collaboration** (kind → recipient): invitation sent → invitee; invitation accepted → owner; invitation declined → current owner (never blindly the original inviter); invitation revoked → invitee (may have no account); collaborator removed → the removed member; role changed → the affected member; ownership transferred → both parties. Removal/role-change emails fire only for active (`accepted`) memberships — never for pending invite rows, whose lifecycle is the invitation flow's. Callers pass stable per-transition idempotency keys (e.g. `collaborator-removed:<widgetId>:<userId>`); keys dedupe notification creation only within a 1-hour window, so concurrent duplicate invocations collapse but genuine repeat transitions (re-role, removal after re-invite) still notify.

Envelope: `notifications.user_id` is the recipient account when known, null for accountless recipients; the delivery address is always persisted to `notifications.recipient_email`. Role copy (capability/exclusion sentences, editor custom-CSS warning) comes from `@announceit/permissions` role presentation — shared with the dashboard, never forked.

## Phase 2

Scheduled publication complete/failure

## Phase 3

Weekly reports, monthly summaries, analytics digests

## Delivery requirements

All emails: retryable, logged, auditable via `notifications` table.

The worker reserves each transition in the database before sending. Calls sharing a key inside the rolling one-hour window reuse the reservation. Each row supplies its own Resend idempotency key, so retries within Resend's 24-hour window can recover the provider ID after an interrupted send or lost status update.

The API worker checks for due email retries hourly and claims at most two per run. A notification gets at most four delivery attempts, including one retry scheduled beyond the provider window if earlier attempts remain unresolved. After the window, a retry may deliver a second email. Rows already marked sent and legacy rows without a retry schedule are excluded from the automatic job.

## Verification

`npm run verify:email`

## Required tests

Template/unit tests per notification type; integration with notification store.
