# Story: Account lifecycle self-service

- **Epic:** `plan:launch-readiness`
- **Difficulty:** medium
- **Priority:** P1

## Problem

Account page is sign-out + status + a TODO. No profile editing, email/password change, linked providers, notification preferences, data export, or account deletion (with billing/collaboration/widget consequences).

## Scope

- Change email/password, edit profile, linked auth providers
- Define and enforce email-verification behavior for signup and email changes; specify Google SSO behavior
- Notification preferences
- Account deletion flow: consequences for owned widgets, billing, collaborations
- Data export (can defer if scoped out explicitly)

## Decisions needed before implementation

- What can an email/password user access before confirming their address?
- Does Google SSO satisfy verification, and must a changed email be verified again?

## UI reference

`plans/ui-overhaul/mockup/account.html` is the existing account-page layout reference. It does not define the profile, credential, notification, export, or deletion flows in this story.

## Acceptance

- User can manage credentials/profile/notifications self-service
- Email-verification policy is explicit and enforced consistently for email/password, Google SSO, and email changes
- Account deletion is spec'd end-to-end (what happens to owned widgets + billing)
- Living specs updated: `plans/features/auth.md`
- `npm run typecheck && npm run lint && npm run test:run` green
