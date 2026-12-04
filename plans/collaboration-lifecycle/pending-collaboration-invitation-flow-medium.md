# Story: Invite and onboard collaborators

- **Epic:** `plan:collaboration-lifecycle`
- **Difficulty:** medium
- **Priority:** P2
- **Depends on:** `plan:email-enumeration`, `plan:tier-quota-enforcement`

## Goal

Let an owner invite a collaborator who has not created an AnnounceIt account, without
revealing account existence or granting access before acceptance.

## Scope

- Define a scoped, expiring invitation token and acceptance/revocation behavior.
- Preserve the selected widget and role through signup and acceptance.
- Explain the selected role's consequences before access is granted, including the custom-CSS
  ability to change the host site's appearance for Editors.
- Reuse the existing role model; do not add organization or cross-widget roles.

## Acceptance

- Only the intended invitee can accept; expired, revoked, or replayed tokens grant no access.
- Membership and collaborator quotas are checked at acceptance, not just invitation time.
- Existing and new-account flows do not expose whether an email is already registered.
- Role and custom-CSS consequences are clear before acceptance.
- Update `plans/features/auth.md`, `plans/features/email.md`, and
  `plans/features/security.md` for the resulting flow.
