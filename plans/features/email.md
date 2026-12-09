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

## Verification

`npm run verify:email`

## Required tests

Template/unit tests per notification type; integration with notification store.
