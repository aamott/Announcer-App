# Widget Designer (Suggestion)

Implemented as WP-16. Full spec: `archive/suggestions/Widget Designer.md`.

## Purpose

Full-screen modal from `Design` / `Customize`. Edits widget appearance, not content
items. Generic across widget types (Phase 1: announcement only).

## Core requirements

- Mobile-first; full-screen on all viewports
- Local draft state during editing; no server calls until Save
- Discard confirms unsaved changes
- Design and Code modes share one draft; update each other
- Long widget names must not break toolbar/cards/forms

## Layout

```text
Nav: [viewports] [Design|Code] [Discard] [Save]
Top: live preview (desktop/tablet/mobile widths)
Bottom: designer tabs OR code editor (Monaco)
```

## Designer tabs (Phase 1)

Basics (name), Theme, Custom CSS. Tabs scrollable at narrow widths.

## Code mode

Edit serialized WidgetConfig JSON/CSS. Syncs with designer fields.

## Save boundary

Explicit Save persists to API; runtime (WP-12) renders saved config.

## Permissions

Only roles with design/config capability (see `features/auth.md`).

## Related plans

`phase-1-ui-widgets.md`, `ui-design-widgets.md`
