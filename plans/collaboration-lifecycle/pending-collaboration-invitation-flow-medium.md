# Story: Invite and onboard collaborators

- **Epic:** `plan:collaboration-lifecycle`
- **Difficulty:** medium
- **Priority:** P2
- **Depends on:** `plan:email-enumeration`, `plan:tier-quota-enforcement`, `plan:share-dialog`

## Goal

Let an owner invite a specific collaborator by email, including someone who has not created an AnnounceIt account, without revealing account existence or granting access before explicit acceptance.

## Scope

- Close the invitation backend gaps in `apps/api/src/collaborators.ts` and migrations: email-keyed invitations for people without accounts, recipient-bound single-use tokens, expiry (30-day target), inviter identity, decline, resend/reissue, revoke-vs-remove audit distinction, and non-owner co-member visibility needed by read-only sharing faces.
- Replace the current "ask them to sign up first" 404 for non-account invitees; preserve anti-enumeration behavior in every response.
- Extend the Share dialog from `plan:share-dialog` with resend, cancel/revoke, copy recipient-bound link, pending age, and expiry display only when the corresponding backend truth exists.
- Build the invite email: inviter name, widget name, plain-language access and exclusions, recipient address, expiry, "if you weren't expecting this, ignore it", and one "Review invitation" CTA that never grants access by itself.
- Build `/invite/:token` review: who invited me, which widget, what I can/cannot do, and which account I am accepting as, with explicit Accept/Decline. Handle wrong-account, signed-out resume, expired, revoked, declined, already-accepted, and already-a-member states distinctly.
- Build invite-signup with the invited email locked, token carried through signup, no payment implication, owner onboarding skipped, and landing on the shared widget with one dismissible welcome/role-guidance banner.
- Explain the selected role's consequences before access is granted, including the custom-CSS ability to change the host site's appearance for Editors.
- Reuse the existing role model; do not add organization or cross-widget roles.
- Add the missing lifecycle emails this story owns: invite declined, invite revoked/removed, resend, and role-changed where those state transitions exist.

## Acceptance

- Only the intended invitee can accept; expired, revoked, or replayed tokens grant no access.
- Membership and collaborator quotas are checked at acceptance, not just invitation time.
- Existing and new-account flows do not expose whether an email is already registered.
- Role and custom-CSS consequences are clear before acceptance.
- Update `plans/features/auth.md`, `plans/features/email.md`, and `plans/features/security.md` for the resulting flow.
- A copied link is the same recipient-bound invitation token, expires with it, and cannot become an open access mode.
- Accept lands on the shared widget; decline closes both sides without error; already-accepted/member links route to the widget without duplicate seats.
- Share-dialog recovery actions appear only for states the backend returns; no control is faked or dead.
- Update API, email, dashboard, and `e2e/collaborator-invitation.spec.ts` coverage; run `npm run verify` and `npm run verify:email` where environment permits.

## Mockups

`invite-email.html`, `invite-review.html`, `invite-signup.html`, `invite-wrong-account.html`, `invite-expired.html`, `invite-accepted-landing.html`, `widget-share.html`, `sharing-invite-dialog.html`
