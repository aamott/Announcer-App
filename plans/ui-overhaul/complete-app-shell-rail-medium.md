# Story: Collapsible rail app shell

- **Epic:** `plan:ui-overhaul`
- **Difficulty:** medium
- **Priority:** P1
- **Depends on:** `plan:ui-primitives`

## Goal

Replace the thin fixed shell in `apps/dashboard/src/components/AppShell.tsx` with the decided collapsible rail, mobile bottom navigation, and compact user menu.

## Scope

- Rework `apps/dashboard/src/components/AppShell.tsx` and `apps/dashboard/src/routing/navigation.ts`: desktop defaults to a 264px expanded sidebar and can collapse to a 76px icon rail; tablet uses the rail posture; wide content remains capped rather than sprawl.
- Keep mobile bottom navigation at Overview / Widgets / Content / Account, 64px plus safe-area inset; Analytics and Billing remain reachable through Account/user menu rather than crowding the bar.
- Replace the bare email/sign-out header controls with a user menu trigger (avatar or initials plus accessible name) containing Account, Billing where useful, a divider, and non-danger Sign out.
- Add visible-on-focus skip links, correct `aria-current`, non-color active indication, accessible names for icon-only rail buttons, and keyboard/focus behavior per `plans/ui-overhaul/01-app-shell.md`.
- Preserve all existing top-level routes in `apps/dashboard/src/routing/routes.tsx`; this story changes shell chrome, not page information architecture.

## Acceptance

- At 360, 768, 1280, and 1920px the shell matches the decided dimensions and does not overlap or horizontally scroll page content.
- Collapse/expand is keyboard operable, announced accessibly, and keeps every nav target at least 44px; collapsed labels are never conveyed by tooltip alone.
- Mobile visual order and keyboard order remain understandable, with working skip links to content and navigation.
- User menu keyboard/focus behavior uses the shared `DropdownMenu`; sign-out still works and is not danger-styled.
- Update or add shell tests and run `npm run verify`; run relevant dashboard/e2e smoke coverage for navigation if existing specs cover it.
- Update `plans/features/ui-design-core.md` for the implemented shell behavior.

## Out of scope

The "Current widget" drill-in sidebar section is explicitly deferred and must not be built.

## Mockups

`shell-desktop.html`, `shell-rail.html`, `shell-mobile.html`
