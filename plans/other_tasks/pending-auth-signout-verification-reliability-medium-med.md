# Fix auth sign-out and verification reliability

- **Difficulty:** medium
- **Urgency:** med
- **Source:** 2026-12-09 review triage

## Problem

Verify Email rechecks on every focus/visibility event without a cooldown, and focus plus visibility can fire together. Start Over can fail silently after `signOut` rejects. Separately, normal sign-out uses supabase-js global revocation, discards the returned error, and is fire-and-forget from the shell; a failed global revocation can leave the persisted local session able to restore on reload.

## Scope

- Throttle/dedupe automatic verification rechecks without harming the canonical return-to-tab auto-continue flow.
- Surface a retryable error when Start Over cannot sign out; never leave a dead-looking button.
- Choose explicit sign-out semantics (for example local sign-out for normal sign-out, or global revocation with honest failure copy), handle returned errors, and avoid unhandled fire-and-forget rejections.
- Keep account lifecycle self-service (`plan:account-lifecycle`) out of scope.

## Acceptance

- Repeated tab switching cannot create an unbounded sequence of session refresh requests.
- Start Over and shell sign-out either remove the persisted session or show a truthful retryable failure.
- Tests cover simultaneous focus/visibility events, sign-out rejection, and successful navigation.
- `npm run verify` passes.
