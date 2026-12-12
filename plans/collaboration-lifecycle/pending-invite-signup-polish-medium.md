# Story: Invite-signup + post-accept polish

- **Epic:** `plan:collaboration-lifecycle`
- **Difficulty:** medium
- **Slice:** 5 of 5 decomposing `plan:collaboration-invitation-flow`
- **Depends on:** `plan:invitation-owner-activation` (slice 4)

## Goal

The polished non-account-invitee path: locked-email signup, token carried through verification/OAuth, invite-aware onboarding, direct landing. Completes `plan:collaboration-invitation-flow` acceptance.

## Scope

- `/invite/:token/signup` per `plans/ui-overhaul/mockup/invite-signup.html` mockup: email locked with explanation ("sent to this address, can't be changed"), name + password OR Google, invitation context summary.
- Token durability: invite URL is the post-auth redirect target for email verification AND Google OAuth; localStorage `{token, createdAt}` as progressive enhancement — same-browser completion auto-attempts acceptance once then clears intent; cross-device or unavailable storage falls back to explicit Accept click. No server-side signup-intent subsystem.
- `signup_source: 'invite'` user metadata; suppress owner onboarding/embed-install prompts when the user owns no widgets.
- Acceptance defensively provisions missing profile/subscription rows inside the acceptance path (not the legacy shell multi-read provisioning).
- Land on shared widget with dismissible welcome/role-guidance banner per `plans/ui-overhaul/mockup/invite-accepted-landing.html`.
- Supabase redirect URL config: add `/invite/*` wildcard — document in `DEPLOYMENT.md`.
- Signup error mapping: generic copy in invite flow even for existing-account errors (anti-enumeration deviation from global auth copy — document in `auth.md`).
- Finish `e2e/collaborator-invitation.spec.ts` critical paths: full-loop invite→review→signup→verify→accept→landing, wrong-account recovery, decline/revoke closure, resend expiry extension, copy-link stability. Do not fake the token path to make Playwright green; partially-integration coverage is acceptable for verification emails.

## Acceptance

- Full `plan:collaboration-invitation-flow` acceptance criteria pass (only intended invitee accepts; expired/revoked/replayed tokens grant nothing; quota rechecked at acceptance; no existence disclosure; consequences clear pre-acceptance).
- A collaborator-only account never receives owner onboarding for somebody else's widget; onboarding eligibility distinguishes owned widgets from accepted collaborations rather than using any visible widget as proof of ownership.
- For an invite-signup account that owns widgets and also collaborates on others, derive owner-onboarding progress and its target only from owned widgets; shared-widget content or serve history must not complete or redirect the owner checklist.
- Specs final: `auth.md`, `email.md`, `security.md`, `database.md`, `ui-design-widgets.md`; `DEPLOYMENT.md` redirect config.
- `npm run verify` + `verify:email` green; delete the umbrella story file after review.
