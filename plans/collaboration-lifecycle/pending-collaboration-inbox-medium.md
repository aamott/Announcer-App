# Story: Manage incoming invitations and leave widgets

- **Epic:** `plan:collaboration-lifecycle`
- **Difficulty:** medium
- **Priority:** P2
- **Depends on:** `plan:collaboration-invitation-flow`

## Goal

Give collaborators one place to review pending widget invitations and manage their
membership.

## Scope

- List the signed-in user's pending invitations; allow accept and decline.
- Let non-owners leave a widget and revoke their own membership.
- Owners cannot leave through this flow; ownership transfer is separate.

## Acceptance

- Users see only invitations addressed to them; decline never grants access.
- Acceptance rechecks authorization and tier quotas; leaving removes access and records the
  required audit event.
- Empty, expired, and revoked invitation states are clear.
- Update `plans/features/auth.md` and `plans/features/ui-design-widgets.md` for the behavior.
