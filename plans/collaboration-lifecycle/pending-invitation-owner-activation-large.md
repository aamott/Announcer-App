# Story: Owner invitation activation + legacy cutover

- **Epic:** `plan:collaboration-lifecycle`
- **Difficulty:** large
- **Slice:** 4 of 5 decomposing `plan:collaboration-invitation-flow`
- **Depends on:** `plan:invite-review-surface` (slice 3)

## Goal

First full end-to-end user-facing activation: owners create email-keyed invitations, the Share dialog gains truthful recovery actions, legacy pending rows migrate. After this slice, `plan:email-enumeration` is structurally closed.

## Scope

1. **Legacy data migration**: `accepted = false` widget_collaborators rows → `widget_invitations` (preserve row id as invitation id, owner as fallback inviter, `now() + 30 days` grace expiry NOT invited_at-based so old rows don't instantly expire), then delete the legacy pending rows. Signed-in verified recipients can still accept legacy invitations: handler resolves `(widget_id, verified email)` → invitation id, then uses the same acceptance RPC — no parallel acceptance path (contract settled in slice 2). Verified session is stronger evidence than token possession; not a security weakening.
2. **Switch `POST /widgets/:id/collaborators`** to create email-keyed invitations (same route, new semantics — it already means "invite"). Uniform response regardless of account existence.
3. **Share dialog** (update `ui-design-widgets.md` — its "deliberately absent" list becomes false here) per `plans/ui-overhaul/mockup/sharing-invite-dialog.html`/`widget-share.html` mockups: owner first, then active members and invitations truthfully; Resend, Copy invite link, Cancel/revoke, pending age, expiry display, pending-role editing, seat copy aligned with the server predicate. Server-truth-only controls — nothing faked; declined/revoked rows show no active invitation actions. Role pickers visibly surface gained/lost consequences and the editor custom-CSS warning before mutation; role-resolution failures render as retryable errors, never as confirmed non-ownership.
4. **Resend throttling** (semantics defined in slice 2): 1 resend/10min/invitation + 20 manual invite emails/owner/rolling-24h, enforced server-side; throttled owners still get copy-link.
5. **Efficiency work** (applies to existing endpoints too): eliminate the N+1 in `buildResponse` (embed users in collaborator query — one `in` filter or PostgREST embed), `Promise.all` independent reads. Target: owner invite ≤ 5 sequential round-trips excluding email.
6. **Member-visible people summaries** via `/widgets/:id/members` for read-only sharing faces.
7. **Invite email final form**: reviewUrl not acceptUrl, recipient address, inviter email, expiry, role consequences + exclusions + custom-CSS warning, safe-to-ignore wording, single "Review invitation" CTA. Optional `waitUntil` async delivery evaluation — adopt if tests stay honest, else keep synchronous (deferred optimization).

## Acceptance

- Full loop works with real email: owner invites never-before-seen email → recipient reviews → accepts/declines → owner sees truth + receives lifecycle email.
- Enumeration regression tests pass: identical responses for existing/unknown accounts in creation AND dashboard messaging — `plan:email-enumeration` can be renamed complete.
- Legacy deep links still accept during grace; legacy rows fully migrated.
- Round-trip budget verified in tests or measurement; no N+1 remains in collaborator paths.
- Sharing role copy and error states preserve the truthful consequences/permissions contract in the rewritten dialog.
- Specs updated: `auth.md` (invitation contract replaces the documented limitation), `security.md` (RATIFY the Turnstile/rate-limit decision + plaintext-token residual risks + OAuth-trust accepted risk — required before activation), `email.md`, `DEPLOYMENT.md` (email-confirmation-stays-enabled mandate).
