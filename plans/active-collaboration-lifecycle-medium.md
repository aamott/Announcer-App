# Epic: Collaboration lifecycle

- **Difficulty:** medium
- **Priority:** P2 — post-launch collaboration improvements

## Goal

Complete the two-sided sharing lifecycle: owners invite specific people to help with a widget, invitees review and explicitly accept or decline, and collaborators can manage pending invitations and shared-widget membership from their own account.

## Sequence

1. The Share dialog shipped in the completed UI overhaul is the owner-facing surface built on today's collaborator endpoints; it must not fake token invites or recovery actions.
2. `plan:collaboration-invitation-flow` closes the token/email/inviter/expiry backend gaps, extends that Share dialog with truthful recovery actions, and builds the `/invite/:token`, invite email, invite-signup, and shared-widget landing surfaces.
3. `plan:collaboration-inbox` adds the account "Sharing" section, Overview invitation attention data, widgets-table owner/access subline data, and leave/self-remove behavior.
4. `plan:ownership-transfer-recipient-confirmation` extends the same receiver-confirmed model to ownership transfer, including explicit billing-responsibility consent.

The invitation story depends on `plan:email-enumeration` and `plan:tier-quota-enforcement`; the inbox does not implement ownership transfer. Ownership transfer remains in Settings → Lifecycle & danger, not in sharing UI.

## 1.1 shipping batch

The sharing PR joins the role-aware recipient review, email invitation creation and recovery, the legacy link bridge, recipient-confirmed ownership, and the account's Owned/Shared filter. Use the existing seat lock and notification transaction for both invitation transitions and receipt. Keep the account-wide inbox and additional member directory details in their own stories.

## Stories

See `plans/collaboration-lifecycle/` — status is visible in filenames.

## Out of scope

Organizations, general-purpose notification infrastructure, custom roles, open link-access modes, and any alternative payer-account ownership model.
