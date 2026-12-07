# Epic: UI overhaul

- **Difficulty:** large
- **Priority:** P1 — replace the intern-era dashboard UI with the approved product design

## Goal

Replace the current dashboard UI with the decided low-chrome, action-first, phone-first product for small non-technical teams. The owner-approved design docs `plans/ui-overhaul/00-direction.md` through `plans/ui-overhaul/08-sharing.md`, `plans/ui-overhaul/CHECKLIST.md`, and the reference HTML in `plans/ui-overhaul/mockup/` are the design source for every story.

## Sequence

1. `plan:ui-theme-foundation` extends the token system into a complete semantic color/elevation foundation (in progress on the overhaul branch).
2. `plan:ui-primitives` builds the shared primitive layer on those tokens.
3. `plan:app-shell-rail` establishes the shell and navigation frame.
4. `plan:widgets-table` replaces the cards-first list.
5. `plan:announcement-scheduling` adds the start/end window model the approved editor and list groups require; it is backend-heavy and may proceed in parallel with steps 3–4.
6. `plan:widget-page` establishes the no-tab widget page.
7. `plan:widget-settings-page`, `plan:share-dialog`, and `plan:widget-guided-setup` can proceed in parallel after the widget page.
8. `plan:designer-route` follows settings because behavioral fields move there.
9. `plan:overview-content-refresh` follows guided setup for install deep links; invitation attention items also depend on `plan:collaboration-inbox`.
10. `plan:billing-analytics-account-refresh` may proceed in parallel, but decision 4 blocks final billing copy.
11. `plan:auth-states-matrix` is independent polish and may be scheduled when capacity allows.

## Shared decisions every story must honor

- Canonical status language: `● Live / ○ Draft / ⚠ Restricted`; say "spending cap" for money and "restricted" only for widget runtime state. Enforcement is best-effort and billing-data-missing states fail open visually.
- Plain-language sharing roles: "Widget owner", "Can manage announcements" (default), "Can edit widget", "Can view only", with exclusions stated at the point of choice. Internal enum names stay unchanged.
- Hide, never disable, capabilities a role can never use. Client gating is advisory UX; RLS and the API worker remain authoritative.
- Say "Draft", never "Unpublished", in user-facing copy.
- Breakpoints: phone `<768`, tablet `768–1023`, desktop `1024–1439`, wide `1440+`; content areas cap around 1400px at ultrawide.
- House style: low-chrome and action-first. No marketing heroes, repeated affordances, badge rows, or stat tiles as heroes.
- Semantic design tokens only; keyboard access, visible focus, reduced motion, dark mode, and small-phone layout are acceptance requirements, not polish.

## Open decision

Decision 4 remains open: `plans/features/billing-payg.md` says PAYG is postponed to release 1.1 while dashboard/API PAYG controls already exist. This blocks only the final billing copy in `plan:billing-analytics-account-refresh`; it does not block other surfaces.

## Stories

See `plans/ui-overhaul/` — status is visible in filenames.

## Out of scope

- Editing the design docs or rebuilding `plans/ui-overhaul/mockup/` as part of implementation stories.
- Sidebar drill-in navigation, bulk widget actions, master-detail content editing, charting libraries, and speculative second-widget-type UI.
- Token invitations, account-wide sharing inbox data, and invitation emails (owned by `plan:collaboration-lifecycle`); `plan:share-dialog` lands first and must not fake those capabilities.
- Backend billing/PAYG policy changes beyond consuming existing API truth.
