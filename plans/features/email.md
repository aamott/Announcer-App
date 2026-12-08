# Email & Notifications

Provider: Resend. Package: `packages/email`. API dispatch: `apps/api/src/email.ts`.

Supabase Auth sends signup verification and password-reset email directly through its SMTP configuration. Local Auth routes messages to Mailpit; hosted Auth SMTP is configured independently from the Resend API transport used by the API worker.

## MVP notifications

**Account:** email verification, password reset

**Billing:** 80% budget warning, 90% budget warning, payment failure

**Collaboration:** invitation sent, invitation accepted, ownership transferred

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
