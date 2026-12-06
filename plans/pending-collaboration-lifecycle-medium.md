# Epic: Collaboration lifecycle

- **Difficulty:** medium
- **Priority:** P2 — post-launch collaboration improvements

## Goal

Complete the two-sided sharing lifecycle: owners invite specific people to help with a widget, invitees review and explicitly accept or decline, and collaborators can manage pending invitations and shared-widget membership from their own account.

## Sequence

1. `plan:share-dialog` in `plan:ui-overhaul` lands first as the owner-facing surface built on today's collaborator endpoints; it must not fake token invites or recovery actions.
2. `plan:collaboration-invitation-flow` closes the token/email/inviter/expiry backend gaps, extends that Share dialog with truthful recovery actions, and builds the `/invite/:token`, invite email, invite-signup, and shared-widget landing surfaces.
3. `plan:collaboration-inbox` adds the account "Sharing" section, Overview invitation attention data, widgets-table owner/access subline data, and leave/self-remove behavior.

The invitation story depends on `plan:email-enumeration` and `plan:tier-quota-enforcement`; the inbox does not implement ownership transfer. Ownership transfer remains in Settings → Lifecycle & danger, not in sharing UI.

## Stories

See `plans/collaboration-lifecycle/` — status is visible in filenames.

## Out of scope

Organizations, general-purpose notification infrastructure, custom roles, open link-access modes, and ownership-transfer billing policy.
