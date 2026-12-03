# Story: Account lifecycle self-service

- **Epic:** `plans/pending-launch-readiness-large.md`
- **Difficulty:** medium
- **Priority:** P1

## Problem

Account page is sign-out + status + a TODO. No profile editing, email/password
change, linked providers, notification preferences, data export, or account
deletion (with billing/collaboration/widget consequences).

## Scope

- Change email/password, edit profile, linked auth providers
- Notification preferences
- Account deletion flow: consequences for owned widgets, billing, collaborations
- Data export (can defer if scoped out explicitly)

## Acceptance

- User can manage credentials/profile/notifications self-service
- Account deletion is spec'd end-to-end (what happens to owned widgets + billing)
- Living specs updated: `plans/features/auth.md`
- `npm run typecheck && npm run lint && npm run test:run` green
