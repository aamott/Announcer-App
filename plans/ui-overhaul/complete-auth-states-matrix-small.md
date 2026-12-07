# Story: Auth states matrix

- **Epic:** `plan:ui-overhaul`
- **Difficulty:** small
- **Priority:** P3
- **Depends on:** none

## Goal

Keep the existing minimal auth cards but close the state-quality leaks identified in `plans/ui-overhaul/07-auth-onboarding.md`.

## Scope

- Update `apps/dashboard/src/pages/auth/SignInPage.tsx`, `SignUpPage.tsx`, `ResetPasswordRequestPage.tsx`, `UpdatePasswordPage.tsx`, `VerifyEmailPage.tsx`, and shared `AuthLayout.tsx`/`apps/dashboard/src/auth/TurnstileSlot.tsx` as needed.
- Map server errors to human copy inside the card, move focus to the alert, preserve entered values, and avoid raw Supabase strings or account-enumerating reset copy.
- Add field-level validation with correct `aria-describedby`/live-region wiring, email keyboard attributes (`autocapitalize`, `spellcheck`, `enterkeyhint`), and appropriate autocomplete values.
- Implement visible Turnstile loading/solved/error states with retry behavior; the dev bypass must remain explicitly non-production and never silently submit without a required token.
- Add visibility/focus-triggered `refresh()` on verify-email while keeping the manual check as fallback.
- Add the one-line product promise under the wordmark on signup only; no split-screen marketing panel.

## Acceptance

- Empty/invalid fields fail locally before avoidable server round trips; server, validation, busy, success, and Turnstile failure states are visually and programmatically distinct.
- Returning to the verify-email tab after using the email link re-checks automatically; manual verification still works.
- Keyboard completion order and mobile keyboard action keys are correct at 360px; desktop autofocus does not appear on mobile.
- Update auth unit/integration tests and `e2e/signup.spec.ts` where applicable; `npm run verify` passes.
- Update `plans/features/auth.md` and `plans/features/security.md` for final validation, error, and Turnstile behavior.

## Out of scope

The invite-signup fork, locked invite email, token resume, and post-accept shared-widget landing belong to `plan:collaboration-invitation-flow`.

## Mockups

`auth-signin.html`, `auth-signup.html`, `auth-verify-email.html`
