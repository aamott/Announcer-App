# Story: Billing, analytics, and account refresh

- **Epic:** `plan:ui-overhaul`
- **Difficulty:** large
- **Priority:** P2
- **Depends on:** `plan:ui-primitives`, `plan:app-shell-rail`

## Goal

Refresh the secondary account surfaces from `plans/ui-overhaul/06-billing-account-analytics.md`: Billing becomes a cost-control console, Analytics gains honest fixed-range usage shape, and Account remains a narrow real page.

## Scope

- Rework `apps/dashboard/src/pages/BillingPage.tsx` around the existing `/billing/status` payload: alerts first, accrued cost, cap/usage meter, remaining amount, reset date, compact plan selection, and co-located PAYG/cap controls.
- Use real confirmation dialogs and server-returned billing status. Reserve payment/invoice information architecture only where honest; never render fake card, invoice, projection, or restricted-state data the API does not provide.
- Decision 4 in `plans/ui-overhaul/00-direction.md` blocks **final billing copy only**: do not write or merge copy that resolves whether launch PAYG controls are visible until the owner resolves the `plans/features/billing-payg.md` inconsistency. Layout and non-PAYG factual states can proceed.
- Rework `apps/dashboard/src/pages/AnalyticsPage.tsx` and `apps/dashboard/src/analytics/AnalyticsDashboard.tsx`: fixed ranges `7D / 30D / Month / All` (default 30D), dependency-free responsive CSS bars with table disclosure, and a strong per-widget table with range views, share, all-time totals, and links.
- Rework `apps/dashboard/src/pages/AccountPage.tsx` as a narrow identity/security page: profile/email verification state, sign-in/security links where real, workspace shortcuts, and non-danger sign-out. Do not invent account deletion or credential editing.
- Reserve the Account page integration slot for the future visible "Sharing" section, but `plan:collaboration-inbox` owns that section and its data; do not render placeholder invitations or memberships.
- Use `UsageMeter`, `Table`, `FilterChips`/segmented control, canonical restricted/cap copy, and informational-versus-billing-source footnotes consistently.

## Acceptance

- Billing fetch failure never renders a restricted warning; copy never promises enforcement is guaranteed or treats Supabase usage as billing truth over Stripe.
- Analytics has no chart-library dependency, no custom date-range picker, accurate zero-view rows, accessible data-table disclosure, and mobile/desktop layouts that do not fake precision.
- Account remains deep-linkable and does not collapse into the user menu; the sharing integration slot is clean but empty until `plan:collaboration-inbox` lands.
- Update `BillingPage.test.tsx`, `AnalyticsPage.test.tsx`, account/dashboard tests, and relevant billing e2e or integration coverage; run `npm run verify` plus billing verification commands where environment permits.
- Update `plans/features/ui-design-core.md`, `plans/features/billing.md`, and `plans/features/billing-payg.md` only insofar as the implemented behavior and resolved PAYG decision require.

## Mockups

`billing-healthy.html`, `billing-warning.html`, `billing-capped.html`, `analytics-desktop.html`, `analytics-mobile.html`, `account.html`, `sharing-account.html`
