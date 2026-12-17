# Story: Use one preview in Design and Code

- Epic `plan:designer-customizer`
- Spec `plans/features/ui-design-widgets.md`

## Approach

Use one preview stage and a native popover next to Save. Native selects and a color input can share the existing secondary actions without inheriting ARIA menu navigation rules. Two toolbars would duplicate controls and leave less room for the editor on phones. A separate preview dialog would cover the result while adjusting its settings.

Render the same device frame and widget iframe in both views. Resize the frame and elide simulated page chrome only when the keyboard reduces the visual viewport. Leave design layout and item counts in the Design Layout panel.

## Acceptance

- Change device width, page background, and custom color from either view without a widget save. Keep preview controls available on read-only links.
- Keep one frame mounted across mode and keyboard changes. Preserve device width, page background, editor focus and state, and the five-pixel divider above Monaco while the keyboard is open.
- Keep the menu scrollable inside the visual viewport. Verify keyboard navigation, browser interaction, and existing Designer actions.

Chromium covered device and background changes in both views, native keyboard navigation, the menu at a 280-pixel visual viewport, and the preview and editor layout during keyboard resize. The dashboard build passed with the existing chunk-size warning tracked in `plans/REFACTOR-BACKLOG.md`.
