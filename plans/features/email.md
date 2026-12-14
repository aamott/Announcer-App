# Email & Notifications

Provider: Resend. Package: `packages/email`. API dispatch: `apps/api/src/email.ts`.

Supabase Auth sends signup verification and password-reset email directly through its SMTP configuration. Local Auth routes messages to Mailpit; hosted Auth SMTP is configured independently from the Resend API transport used by the API worker.

## MVP notifications

**Account:** email verification, password reset

**Billing:** 80% budget warning, 90% budget warning, payment failure

Stripe's signed failed-payment events send the account owner a recovery link to Billing. The reservation key is the Stripe invoice ID, so retries and replays of that invoice share one email record. Renewal failures use the latest invoice of the currently tracked subscription. When Stripe confirms recovery the dashboard clears the alert.

**Collaboration** (kind → recipient): invitation sent → invitee; invitation accepted → owner; invitation declined → current owner (never blindly the original inviter); invitation revoked → invitee (may have no account); collaborator removed → the removed member; role changed → the affected member; ownership transferred → both parties. Removal/role-change emails fire only for active (`accepted`) memberships — never for pending invite rows, whose lifecycle is the invitation flow's.

Envelope: `notifications.user_id` is the recipient account when known, null for accountless recipients; the delivery address is always persisted to `notifications.recipient_email`. Role copy (capability/exclusion sentences, editor custom-CSS warning) comes from `@announceit/permissions` role presentation — shared with the dashboard, never forked.

## Phase 2

Scheduled publication complete/failure

## Phase 3

Weekly reports, monthly summaries, analytics digests

## Delivery requirements

All emails: retryable, logged, auditable via `notifications` table.

The worker reserves an email in the database before sending. Legacy collaboration commands reserve their emails in the same transaction as the membership or ownership change and audit entry. The database serializes those commands against the widget and rejects stale membership changes. Replayed accepts and unchanged roles create no second reservation. Other email callers may share an idempotency key to reuse a reservation within a rolling hour. Each row supplies its own Resend idempotency key, so retries within Resend's 24-hour window can recover the provider ID after an interrupted send or lost status update.

The API worker checks for due email retries hourly and claims at most two per run. A notification gets at most four delivery attempts, including one retry scheduled beyond the provider window if earlier attempts remain unresolved. After the window, a retry may deliver a second email. Rows already marked sent and legacy rows without a retry schedule are excluded from the automatic job.

A delivery or response failure after a collaboration commit leaves the reservation available to the hourly job. Errors carry the notification ID in Worker logs. Operators can inspect exhausted reservations in `notifications` by filtering for `status <> 'sent' and delivery_attempts = 4`.

## Verification

`npm run verify:email`

## Required tests

Template/unit tests per notification type; integration with notification store.

An invite email is sent to the specified address whether or not it belongs to an account. Its review link explains the role, expiry, and how to ignore an unexpected invite. An ownership request sends its recipient a link to review the widget and acknowledge future billing responsibility. Completion still sends both ownership notices from the same transaction as the transfer.
