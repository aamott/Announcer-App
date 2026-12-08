# 08 — Sharing

Decided sharing direction, owner-approved. Synthesized from UX/IA/codebase research (the three `research-sharing-*.md` docs, now deleted — their superseded recommendations are not repeated here; backend facts live on in the Backend gaps section below). This is the two-sided model: owners manage _who can access this widget_; collaborators see _what's shared with me_.

## Mental model

**"Invite a person to help with this widget."** Not "share a link", not "add a user to the workspace". Access is per-widget, always.

- **Named email invitations to a specific person.** No open "anyone with the link" join/edit links — research consistently shows link sharing hides the audience and access persists out of momentum.
- **A copied invite link is a delivery fallback, not a second access policy**: it is the same recipient-bound, single-use invitation token, for when email fails (spam, WhatsApp habits). It expires and is revoked with the invitation.
- Every invitee accepts with their own account; identity, auditability, and revocation are never optional.
- UI copy says **"Sharing" / "Share"** — never "Collaborators" (the audience won't parse it; "collaborators" may survive only as internal code naming).

## Roles and copy

Plain-language capability labels with exclusion sentences; internal enum names (`owner`, `editor`, `announcement_manager`, `viewer`) stay unchanged in code.

| Internal role | UI label | UI description | Notes |
| --- | --- | --- | --- |
| `owner` | **Widget owner** | "Full control of this widget, including people and ownership transfer." | Not assignable; changes hands only via transfer |
| `announcement_manager` | **Can manage announcements** | "Can create, edit, and delete announcements. Cannot change design, settings, or people." | **Default invite role** — least privilege that completes the most common job |
| `editor` | **Can edit widget** | "Can edit announcements, design, and widget settings. Cannot manage people or transfer ownership." | Deliberate upgrade, never the default |
| `viewer` | **Can view only** | "Can view widget content and analytics. Cannot change anything." | Read-only access |

Rules: few roles (four, no more); capability language beside every role at the point of choice; exclusions stated ("Cannot change design, settings, or people"); the inviter reads back the access summary before sending; role changes show what is gained or lost; people management stays owner-only; exactly-one-owner invariant — removal/demotion of the last owner without transfer is impossible.

## Owner surfaces

- **Share dialog** — opened from the widget page toolbar's Share button (faces visible without a click). **Not in Settings.** Contents: one honest people list — owner row first, then active members and pending invitations together — each with name/email, capability label, status, and invited/expiry dates; per-row actions (change role, resend, copy invite link, revoke/remove); the invite form (email + role picker with capability descriptions, defaulting to "Can manage announcements"); and the seat disclosure ("1 of 1 seats used") before sending. No hidden advanced screen.
- **Settings → Lifecycle/Danger** — transfer ownership lives here, as a dedicated confirmed flow (never a dropdown role): target must be an active collaborator first; copy states exactly what changes, what happens to the current owner (becomes "Can edit widget"), and what happens to billing (nothing — billing is account-scoped and does not move).
- Removal dialog states consequences plainly: access ends immediately; announcements they created remain.

## Collaborator surfaces

- **Widgets table:** shared widgets appear in the same table as owned ones — no separate hub, no "Shared with me" junk drawer. Rows carry an owner/access subline in plain language: "Maya Rivera's widget · you can manage announcements". A pure collaborator's empty state must not be "create your first widget".
- **Widget page role degradation:** per the role table in `04-widget-detail.md` — access line under the status line, read-only faces chip, hidden Customize/gear by role, read-only preview note. Hide, never disable.
- **Account page → "Sharing" section:** pending invitations (accept/decline) + widgets shared with me (widget · owner · my role · **Leave**). Owners cannot leave their own widget — transfer is the only exit. Leaving has a confirm dialog and notifies the owner.
- **Overview "needs attention":** pending invitations appear as attention items with Accept/Decline — time-sensitive and actionable. No persistent nav badges in v1 (invitations arrive by email; badge infrastructure is speculative).
- **Nav impact: none.** No new nav items; bottom nav stays at 4, sidebar at 6.

## Invitation lifecycle

1. **Email** — trust before action: inviter name, widget name, what you'll be able to do, what you won't, one CTA ("Review invitation" — clicking the email never grants access by itself), the recipient address it was sent to, expiry, and "if you weren't expecting this, ignore it".
2. **`/invite/:token` review page** — answers four questions before any action: who invited me, which widget, what will I be able to do (capability list with exclusions), which account am I accepting as. Explicit **Accept / Decline**. Never a silent accept.
3. **Branches:**
   - **No account:** minimal signup carrying the token through; never implies payment; invite-driven signups **skip the owner first-run onboarding** and land on the shared widget, with at most one dismissible role-guidance line.
   - **Signed in, right account:** accept → land directly on the shared widget.
   - **Signed in, wrong account:** clear mismatch state — "this invitation is for another email" — with switch-account path; never consume the invite under the wrong identity.
   - **Signed out:** sign in, resume the token (standard redirect preservation).
   - **Expired:** specific expired page with next step ("ask the owner to resend"); owner can resend/reissue after expiry. 30-day expiry is the target (friendlier for volunteers than 7).
   - **Declined:** closure for both sides; no error.
   - **Already accepted / already a member:** route to the widget, never an error or duplicate seat.
   - **Revoked:** clear "no longer available" page.
4. **Owner-side row states** cover pending (age, expiry countdown), accepted, expired, revoked, declined — resend/copy/revoke are first-class recovery, not nice-to-haves.

## Emails needed

Existing templates: invite sent, invite accepted (to owner), ownership transferred (both parties). **Missing, to add:** invite declined (to owner), invite revoked/removed, role changed, collaborator removed, resend (same template, re-dispatchable). Copy rules: sender identity + widget specificity in subject lines; role capabilities and exclusions in the body.

## Explicitly out of scope (enterprise noise)

Custom roles and permission matrices; groups/inheritance; SSO/SCIM/directory sync; approval chains; bulk role operations; audit-log export; time-limited access; commenter as a separate role; per-announcement exceptions (per-widget boundary stays); a separate "Shared with me" repository page; anonymous/open edit links — **never**.

## Backend gaps (carried over from the codebase research)

Facts about the current implementation (`apps/api/src/collaborators.ts`, `supabase/migrations/20261207230844_init.sql`, `20261207230846_rls.sql`, `20261207230855_rls_hardening.sql`, `packages/email/src/templates/collaboration.ts`). The sharing direction above requires closing these:

**Missing endpoints / server capabilities:**

1. **Resend invite** — no endpoint; re-inviting is a 409 today.
2. **Decline invite** — no endpoint, no audit action, no email. DELETE of one's own row is blocked by 0007 RLS hardening; must go through the worker.
3. **Leave widget (self-remove)** — `DELETE /collaborators/:userId` is owner-only (`requireOwner`).
4. **Account-wide invitations + memberships with names** — no endpoint like `GET /me/invitations` or "widgets shared with me". `listWidgetRoleAssignments` returns only `{widgetId, role}` — no widget name, no owner identity, no pending state. Widget names are readable via RLS client-side, but owner identity is not: `users_select_self` blocks reading other users' rows in the browser. Needs a service-role endpoint returning `{widget, ownerName/Email, myRole, acceptedAt}` or a security-definer view/RPC.
5. **Email/token invites for non-account invitees** — invites are keyed by `user_id`; the system cannot represent an invite for an email with no account at all. Today the invite endpoint 404s for non-account emails ("Ask them to sign up first"). The direction requires schema additions: invitation token, expiry, email-keyed invites.
6. **Inviter identity on pending rows** — `widget_collaborators` has no `invited_by` column; audit logs record it but are not exposed to customers.
7. **Expiry** — no expiry tracking beyond `invited_at`; no expired-state derivation anywhere.
8. **Revoke-vs-remove distinction** — DELETE works on pending rows but copy/audit treat both as `collaborator.removed`.
9. **Non-owner visibility of co-members** — RLS allows members to SELECT collaborator rows, but they can't resolve names/emails client-side (users RLS), and `GET /collaborators` is owner-only — non-owners currently see nothing about the team. The read-only faces chip needs a members endpoint or widened read path.

**Missing emails:** invite declined, invite revoked/removed, role changed, collaborator removed, resend.

**The current 404 for invitees without accounts** (`collaborators.ts` — "No AnnounceIt account was found for that email") is the single largest blocker: the entire email/token invite journey depends on replacing it. It is also an account-enumeration leak by design in Phase 1 — the token model closes it.

**Already in place (reusable):** per-user index on `widget_collaborators.user_id`; RLS select access to one's own rows including pending (account-wide pending reads are possible via PostgREST today); `MembershipView` endpoint; audit-log infrastructure; typed email pipeline; permission engine with quota checks (`canAddCollaborator`); client role map + invalidation bus (`widgetMembershipApi.ts`).

**Note:** the pending `plan:collaboration-lifecycle` epic (invitation-flow → inbox) already scopes much of this backend work; the overhaul stories depend on it or must be sequenced with it.

## Mockups

Files in `plans/ui-overhaul/mockup/` (plain names, not links; sharing mockups are being revised in parallel):

- `widget-share.html` — the Share dialog (people list, pending invites, invite form)
- `widget-member.html` — widget page as an announcement manager sees it
- `sharing-*.html` — the sharing surfaces: widgets table with owner/access sublines (desktop + mobile), Account → Sharing section, overview attention item, leave/remove confirmations
- `invite-*.html` — the invitation journey: email, `/invite/:token` review with Accept/Decline, token-carrying signup, wrong-account, expired, post-accept landing
