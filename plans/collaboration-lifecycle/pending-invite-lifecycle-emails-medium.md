# Story: Invitation lifecycle email + audit foundations

- **Epic:** `plan:collaboration-lifecycle`
- **Difficulty:** medium
- **Slice:** 1 of 5 decomposing `plan:collaboration-invitation-flow`
- **Depends on:** nothing — standalone value, no invitation schema required

## Goal

Build the email/audit/notification plumbing the invitation flow will need, and immediately ship the parts that have value today: role-changed and member-removed emails for transitions that already exist.

## Scope

1. **Schema migration** (`invitation_lifecycle_foundations`):
   - `notifications.user_id` → nullable; add `recipient_email text` column (invite emails must be loggable for people without accounts; `user_id` stays populated whenever the recipient account is known).
   - `audit_logs.actor_user_id` → nullable (token-only decline has no authenticated actor; `metadata` carries the honest recipient-email context instead).
   - Extend `audit_action` enum: `collaborator.invited`, `collaborator.invite_resent`, `collaborator.invite_revoked`, `collaborator.invite_declined`. NOTE: Postgres `alter type add value` cannot be used inside the same transaction that uses the new value — verify Supabase migration behavior and split into two migrations if needed.
   - RLS/grant posture unchanged; update `scripts/db-verify.mjs` expectations.
2. **Email package** (`packages/email`):
   - Nullable-user envelope support in types/orchestrator/store.
   - New pure templates in `templates/collaboration.ts`: `invite_declined` (→ current owner), `invite_revoked` (→ invitee), `collaborator_removed` (→ removed member), `role_changed` (→ affected member). Shared layout/escape helpers already exist.
   - Idempotency keys passed by callers: stable per transition, e.g. `invitation-declined:<invitationId>`; Resend dedupes same-key retries for 24h.
   - Role-presentation copy (capabilities, exclusions, editor custom-CSS warning) extracted into `packages/permissions` so dashboard + email templates never fork copy.
3. **Immediate wiring** (value today, pre-invitation-flow): send `role_changed` on existing role-change endpoint and `collaborator_removed` on existing active-member removal. IMPORTANT: `changeCollaboratorRole`/`removeCollaborator` also operate on legacy pending rows — implementation MUST branch on `membership.accepted` so deleting a pending row (today's de-facto revoke) never emails "you've been removed" to someone who never had access. Recipient rule everywhere: current owner for owner-directed events, never blindly the original inviter.
4. Do NOT send role-changed emails for pending-invite re-roles — reserve for active members (access consequences actually changed).

## Out of scope

Anything token/invitation-schema related, `waitUntil` async delivery, resend throttling (lands with slice 4).

## Acceptance

- Migration applies clean on dev; `npm run db:verify` green with updated matrix.
- Role change and member removal in the current UI produce correct emails through the real pipeline (verify:email where env permits).
- Templates unit-tested (snapshot/copy assertions incl. custom-CSS warning for editor); notification rows correct for non-null `user_id` in real callers and for null `user_id` — the null case is necessarily synthetic in this slice since no caller yet sends to accountless recipients.
- `plans/features/email.md` + `database.md` updated; `npm run verify` green.
