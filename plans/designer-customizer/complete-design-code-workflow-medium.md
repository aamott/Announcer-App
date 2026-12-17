# Story: Simplify Design and connect it to Code

- Epic `plan:designer-customizer`
- Spec `plans/features/ui-design-widgets.md`

## Accepted changes

- Open Theme first. Keep Theme, Layout, Colors, Text, and Spacing available as native selection buttons beside the preview. Put counts and rotation under the layout that governs them.
- Show custom CSS status and an Edit CSS action that opens Overrides. Return to the chosen Design panel with the same draft. Preserve authored CSS around the managed token block during visual edits.
- Keep the shared renderer, permissions, preview comparison, offline workflow, and save behavior. Custom CSS retains its cascade over visual settings.

## Acceptance

- Desktop and phone users can move between the five panels and edit the same pending design in either view.
- Code-authored tokens update visual controls. Visual edits update only the managed CSS block. The latest authored CSS and selected panel survive switching views.
- Browser and repository checks cover the panel and CSS round trips.

All five Designer browser tests passed, including keyboard-open layouts on an emulated phone. The focused tests covered changes flowing between Design and Code and preservation of authored CSS. The full repository checks and dashboard build passed.
