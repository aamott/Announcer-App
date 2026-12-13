# Story: Invitation backend — schema, token primitives, handlers (dormant)

- **Epic:** `plan:collaboration-lifecycle`
- **Difficulty:** large
- **Slice:** 2 of 5 decomposing `plan:collaboration-invitation-flow`
- **Depends on:** `plan:invite-lifecycle-emails` (slice 1), `plan:collaboration-notification-durability`

## Goal

Additive, dormant invitation infrastructure: schema, typed contracts, owner lifecycle handlers, public review/accept/decline handlers — wired into the router but with no production UI creating invitations yet. Legacy user-keyed flow keeps working unchanged.

## Architecture decisions (settled by design review — do not re-litigate)

- **Logic lives in TypeScript** per repo conventions (`invitationRules.ts` pure state machine, `invitationsStore.ts` persistence, `invitationCommands.ts` owner handlers, `invitationRedemption.ts` public handlers). Keep them OUT of `collaborators.ts` — it is near the file-size threshold.
- **Acceptance Postgres RPC**: `accept_widget_invitation(p_invitation_id uuid, p_user_id uuid)`. Lookup-by-token or by-verified-email happens in the handler's initial read; the RPC keys on the resolved invitation id and re-checks everything under lock. This one contract serves both the token flow and the legacy acceptance-by-email bridge (slice 4 resolves widget+email → invitation id) — no second acceptance path. It is a mechanical storage/serialization primitive (lock row → re-check state/expiry/recipient/tombstone → mark invitation accepted → insert membership → insert audit → return outcome enum), NOT a home for product logic. Justification: acceptance is the one security-critical multi-table transition; a pure-TS sequence is race-prone or needs a compensating saga. Quota trigger fires inside the same transaction; failure rolls everything back.
- Revoke/decline/resend/re-role use single-row conditional updates (`id` matches and `status = pending`). An update that affects no rows loses the race; email-bearing updates must reserve the email in the same transaction.
- **Token plaintext in the invitation row.** Honest rationale (corrected by security review): a token holder can view invitee/inviter PII on the review page and can decline — but both are inherent to link POSSESSION under any storage scheme. Hashing would only help against read-only DB disclosure (backups/logs/replicas) converting to live tokens; that protection is a poor trade against key-management complexity given tokens rotate on resend, expire in 30 days, and decline is reversible. The accurate residual risks to document in `security.md`: decline-DoS by forward recipients, review-page PII exposure to forward recipients, URL-in-logs exposure under any scheme. 32 random bytes via `crypto.getRandomValues`, base64url no padding. Never in list responses — only the owner-only link endpoint returns it.

Invitation mutations that require email must reserve the existing `notifications` row in the same transaction as the transition and audit. Reuse the delivery reservation and retry contract in `plans/features/email.md`. Use conditional updates for no-email transitions and give email-bearing transitions a database transaction boundary.

## Schema

`widget_invitations`: `id`, `widget_id` FK cascade, `email` (lowercase check), `role` (≠ owner), `status` enum pending/accepted/declined/revoked, `token unique`, `send_count`, `invited_by`/`inviter_email`/`inviter_display_name` snapshots, `invited_at`/`last_sent_at`/`expires_at`, `accepted_at`/`accepted_by`/`declined_at`/`revoked_at`/`revoked_by`, `unique(widget_id, email)`. RLS enabled, ZERO browser policies, revoke all from anon/authenticated, service-role only. `widget_collaborators.invitation_id` nullable FK + partial unique index.

Key semantics:

- **Expiry is derived** (pending + expires_at <= now); no cron.
- One row per (widget, email); re-inviting terminal rows reopens with fresh token + cleared terminal fields. History lives in audit_logs.
- **Seat predicate: members + pending unexpired invitations count; expired do not** (owner-approved 2026-12-09 — prevents permanent seat leakage). WARNING — not fully dormant: the membership-insert quota trigger MUST count both tables (direct membership inserts otherwise bypass live-invitation seats), which is surgery on today's production enforcement path. Mitigations: behavior is provably identical while no invitation rows exist (true until slice 4 cutover), integration tests MUST re-verify the legacy user-keyed invite path green post-rewrite, and `auth.md`/`database.md` specs are updated IN THIS SLICE (they must describe the split-brain interim truthfully). New separate trigger on invitation insert/update-of-status/expires_at, same advisory-lock pattern.
- Acceptance ordering inside RPC: mark invitation accepted BEFORE inserting membership → conversion is net-neutral under quota.

## Endpoints (additive)

New owner surface (dormant — no UI yet, but fully functional for tests): `POST /widgets/:id/invitations` (creation — owns the terminal-row reopen semantics: re-inviting declined/revoked reopens the same `(widget_id, email)` row with fresh token + cleared terminal fields), `PATCH/DELETE /widgets/:id/invitations/:invitationId`, `POST .../resend`, `GET .../link`, `GET /widgets/:id/members` (never includes tokens; member-viewer PII scope — invitee/member emails visible to non-owner members — needs explicit owner sign-off at implementation). Public: `GET /invites/:token`, `POST /invites/:token/accept` (auth-required), `POST /invites/:token/decline` (token-only, signed-out allowed — owner-approved). Do NOT touch the legacy `POST /widgets/:id/collaborators` behavior — slice 4 re-points it.

**Resend semantics** (throttling arrives in slice 4): unexpired resend reuses token, extends nothing, `send_count++`; expired resend rotates token, extends expiry 30 days, re-consumes seat (quota-enforced).

**Invite email**: this slice owns the initial `invitation` template (reviewUrl, never acceptUrl; inviter identity, widget name, role consequences + exclusions, expiry, safe-to-ignore) — creation/resend must send real mail, not the legacy `/sharing` link variant. Slice 4 only refines copy.

## Verified-email binding predicate (exact — implement nowhere else)

Inside the RPC against `auth.users` at lock time: `auth.users.email` (post-confirmation-flip column) matches invitation email AND `email_confirmed_at is not null` AND no pending `email_change`. The worker-side `authenticate()` must ALSO parse `email_confirmed_at` into the user representation — but only as a friendly pre-check; the RPC is authoritative and immune to config drift. Documented accepted risk: OAuth-provider-verified emails are trusted at provider strength. `DEPLOYMENT.md` gains a mandate that Supabase email confirmation stays enabled — binding strength silently inherits that config. Note binding correctly breaks when an invitee changes email post-invite (they need re-invite) — desirable, expect support noise.

## Quota lock-key pinning

The advisory lock key MUST match the existing `enforce_collaborator_quota` trigger's key exactly (per-widget) and be shared across the invitation-status trigger, the acceptance RPC, and the resend-of-expired path. Per-invitation keys would let two concurrent accepts of different invitations both pass at one free seat. The concurrency integration test MUST use two distinct invitations to catch this.

## Integration-time watchouts (from slice-1 review)

- The slice-1 `invite_declined` owner email says "the collaborator seat is free" — true only once declined rows actually stop counting under the seat predicate this slice builds. Verify the copy is accurate at integration time.
- The existing `audit_logs_insert_actor` RLS policy requires `actor_user_id = auth.uid()`; token-only decline writes null actors. Service-role inserts bypass RLS so nothing breaks, but record the deliberate posture in the migration comments and confirm no browser-path insert depends on the relaxed column.

## Anti-enumeration contract

Creation response identical for existing/unknown accounts (closes `plan:email-enumeration` structurally). No account-existence probe in any response. Unknown tokens → uniform 404 `invitation_not_available`. `Cache-Control: no-store`. GET review is side-effect-free (mail scanners can't consume). Uniformity extends to timing AND failure paths — synchronous email-send failure must not alter the response shape. **Turnstile decision (resolved in review, ratify in `security.md` by slice 4)**: no Turnstile on GET (256-bit tokens are unharvestable; per-IP edge rate limiting is the real flood control); signed-out decline POST gets a two-step confirm interstitial AND/OR Turnstile — enterprise scanner sandboxes auto-click rendered buttons, which would mass-decline invitations before humans read them; accept optional (already requires verified session).

## Testing

- Unit: table-driven state machine matrix (terminal states beat expiry), transition validation, wrong-account/unverified rejection, uniform responses, audit metadata.
- Integration (dev Supabase): schema/privileges verification, concurrent accepts → one membership, accept/revoke race serialized, acceptance quota net-neutral at cap, expired frees seat, resend-of-expired re-consumes + enforced, browser roles fully locked out.

## Acceptance

- All the above green; `npm run verify` + relevant integration suites pass with zero skips; `plans/features/auth.md` + `database.md` updated for the seat predicate and schema reality of this slice.
