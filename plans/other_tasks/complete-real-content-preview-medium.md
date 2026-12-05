# Task: Preview real announcement content in the designer

- **Difficulty:** medium
- **Priority:** P2
- **Depends on:** `plan:designer-runtime-parity`

## Goal

Replace the designer's static-only sample with a preview of real announcement content for the current widget, using the same rendering contract as the live runtime.

## Scope

- Define which current-widget announcement is previewed and how an empty widget is shown.
- Decide whether unsaved content is included; do not add Blog preview or a second renderer.
- Keep loading/error states usable when preview data cannot be loaded.

## Acceptance

- The designer can preview actual announcement content and a clear empty state.
- Preview output follows `plan:designer-runtime-parity` and does not diverge from runtime styling.
- Tests cover content, empty, loading, and error cases.
- Update `plans/features/ui-design-widgets.md` with the resulting behavior.
