# Story: Manage incoming invitations and shared widgets

- **Epic:** `plan:collaboration-lifecycle`
- **Difficulty:** medium
- **Priority:** P2
- **Depends on:** `plan:collaboration-invitation-flow`

## Goal

Give collaborators one honest account-level Sharing section for pending invitations and widgets shared with them, and provide the data other UI surfaces need to describe access in plain language.

## Scope

- Build the Account page "Sharing" section reserved by the UI overhaul billing/account refresh: pending invitations with Accept/Decline, plus widgets shared with me showing widget, owner, my plain-language role, and Leave.
- Add the Overview needs-attention invitation item hook the refreshed Overview page is designed to consume; no persistent nav badge or separate notification inbox.
- Provide the account-wide data the widgets table needs for owner/access sublines such as "Maya Rivera's widget · you can manage announcements"; until this endpoint exists the table renders role-only context.
- Close backend gaps through the API worker/service role: account-wide pending invitations and memberships endpoints returning widget name, owner name/email, role, status, timestamps, and expiry; leave/self-remove for non-owners; and member identity data the browser cannot read under `users_select_self` RLS.
- Owners cannot leave through this flow; ownership transfer remains the only owner exit and lives in Settings → Lifecycle & danger.
- Add the missing membership-state emails this story needs, especially owner notification when a collaborator leaves/removes themselves and collaborator-facing removal/role-change mail where those transitions are not already owned by `plan:collaboration-invitation-flow`.
- Keep audit events precise for accept, decline, leave/self-remove, revoke, and removal.

## Acceptance

- Users see only invitations addressed to them; decline never grants access.
- Acceptance rechecks authorization and tier quotas; leaving removes access and records the required audit event.
- Empty, expired, and revoked invitation states are clear.
- Update `plans/features/auth.md` and `plans/features/ui-design-widgets.md` for the behavior.
- Account Sharing, Overview attention, and widgets-table sublines all consume the same account-wide endpoint semantics rather than deriving conflicting truth client-side.
- Leave is confirmed, immediate, hidden for owners, and notifies the owner without exposing other members' private data.
- Update API/dashboard tests and relevant collaboration e2e coverage; run `npm run verify` and `npm run verify:email` where environment permits.

## Mockups

`sharing-account.html`, `sharing-overview-invite.html`, `sharing-widgets-table.html`, `sharing-widgets-table-mobile.html`, `sharing-leave-confirm.html`
