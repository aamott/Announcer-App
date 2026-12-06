# Story: Guided widget setup focus mode

- **Epic:** `plan:ui-overhaul`
- **Difficulty:** large
- **Priority:** P1
- **Depends on:** `plan:widget-page`

## Goal

Replace fragmented install/checklist placement with `/widgets/:id/setup`: a resumable, phone-first focus mode that takes an unverified widget to its first verified browser-embed serve.

## Scope

- Add the focus-mode route in `apps/dashboard/src/routing/routes.tsx` outside or bypassing the normal shell: no app sidebar, minimal top bar (Exit setup, widget name, step position), centered narrow content at every viewport.
- Routing rules: when `firstServedAt == null`, `/widgets/:id` routes into setup; exiting midway returns to `/widgets`; opening or deep-linking an unverified widget resumes setup; verified widgets leave setup and use the normal page.
- Flow: platform picker first ("Where is your website built?"), tailored numbered steps for WordPress, Squarespace, Wix, Webflow, Shopify, plain HTML, and Other, with the embed code appearing at the exact paste step.
- Add the developer handoff as a `mailto:` path with prefilled instructions and embed code. There is no existing backend endpoint for sending install instructions, so this story must not pretend server email exists.
- Verification consumes/extends `apps/dashboard/src/widgets/EmbedVerificationStatus.tsx` as the single fresh/stale/verified state machine; do not reimplement contradictory verification logic in the setup page.
- Implement passive detection: visibility/focus-triggered refetch, light polling only while setup is visible and unverified, manual Check now, and permanent stop after verification.
- Implement shame-free stale escalation with ordered debug causes, the success moment ("It's live" + first-served fact), and one next action.
- Retire the per-widget onboarding/checklist and `EmbedInstallGuide.tsx` placement this replaces; keep reusable guidance extraction compatible with the overview checklist owned by `plan:overview-content-refresh`.

## Acceptance

- A new unverified widget cannot land on the management page, exits cleanly to Widgets, resumes on re-entry, and reaches the success state when `firstServedAt` appears.
- Copy honestly says verification proves the runtime served the widget to a browser-originated embed request, not installation in a particular location or client rendering.
- Platform instructions are concrete and mobile-readable; embed copying uses the existing copy primitives and works one-handed.
- Focus return from another tab triggers an immediate re-check; no polling continues after verification or when hidden.
- Update `OnboardingChecklist.test.tsx`, embed/widget integration tests, and relevant e2e coverage in `e2e/widget-creation.spec.ts`; `npm run verify` passes.
- Update `plans/features/ui-design-widgets.md` and `plans/features/embed-ux.md` for the setup and verification contract.

## Mockups

`widget-setup.html`, `widget-setup-stale.html`, `widget-setup-done.html`
