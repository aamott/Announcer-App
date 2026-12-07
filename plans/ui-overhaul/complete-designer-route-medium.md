# Story: Designer as a full-screen route

- **Epic:** `plan:ui-overhaul`
- **Difficulty:** medium
- **Priority:** P2
- **Depends on:** `plan:widget-settings-page`

## Goal

Convert the designer from the `WidgetDesignerDialog` modal into the dedicated `/widgets/:id/design` route with the page-context canvas as its default preview.

## Scope

- Add `/widgets/:id/design` in `apps/dashboard/src/routing/routes.tsx`; the widget page Customize action and old `/design` redirect land here.
- Refactor the modal designer into `apps/dashboard/src/widgets/designer/WidgetDesigner.tsx` as a routed page shell while reusing the working internals: `DesignerNav.tsx`, `DesignerEditor.tsx`, `CodeEditor.tsx`, `WidgetPreview.tsx`, `useDesignerState.ts`, themes, preview, and code-sync logic.
- Default the preview to the page-context canvas (light page context unless a stored user preference says otherwise), with light/dark/checkerboard/custom context controls and device widths. Do not fabricate a customer page screenshot.
- Make the designer design-only: remove name, `maxItems`, and restricted-message editing because those fields now live in Settings; the preview continues to apply the saved `maxItems` cap.
- Keep explicit labeled Save/Discard, dirty indication, close confirmation, `beforeunload` guarding, and a single config persistence call. There is no autosave.
- Keep progressive disclosure: visual theme gallery, colors and shape first, typography/layout disclosed, custom CSS as the explicit power path; Monaco follows dashboard light/dark theme.

## Acceptance

- The modal wrapper and `DesignTab.tsx` entry are removed; direct route loads, reloads, back/forward navigation, and role-appropriate hidden/read-only behavior work.
- Simple customization is fully usable at 360px; Code mode remains available but may be desktop-optimized and honestly cramped on phones.
- Save applies immediately to the live embed with clear copy, stays on the route, and performs one config write rather than split name/config writes.
- Invalid CSS/preview failures cannot break the designer shell; keyboard shortcuts and focus behavior follow `plans/ui-overhaul/05-designer.md`.
- Update designer unit tests plus any affected e2e coverage; `npm run verify` passes.
- Update `plans/features/ui-design-widgets.md` for the routed, design-only designer.

## Mockups

`designer-desktop.html`, `designer-mobile.html`, `designer-dark-context.html`, `designer-code-mode.html`
