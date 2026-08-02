# Phase 1 UI — Navigation & Routes

Phase 1 subset of end-state UI (`ui-design-core.md`). Build so later phases extend
the same structure — no announcement-only route patterns.

## Core rule

Hide or defer future features; do not redesign IA to avoid unused space. Widget-type
agnostic shells even though Phase 1 ships announcement widgets only.

## Desktop navigation

```text
Overview | Widgets | Content | Analytics | Billing | Account
```

Left nav rail (collapsible; expanded default). Top bar: page title, primary action,
search when useful, account menu, status indicators.

## Mobile navigation

```text
Overview | Widgets | Content | Account
```

Analytics and Billing nested under Account. Bottom nav; touch-friendly cards, not
dense tables.

## Route model

```text
/  /overview  /content  /widgets  /widgets/:id
/widgets/:id/{overview,content,design,analytics,sharing,settings}
/analytics  /billing  /account
```

`/home` may redirect to `/overview`. Preserve: account overview, content workspace,
widget list, widget detail shell, consistent sub-sections, separate billing/account.

## Widget detail sections (all widget types)

```text
Overview | Content | Design | Analytics | Sharing | Settings
```

## Permissions-aware UI

Gate actions with `packages/permissions` via PermissionGate. Disabled controls
reflect role; server/RLS is authoritative — never trust client role alone.

## Content naming

Use `Content` page (not `Announcements`) where clear. Shared editor shell preferred
over one-off pages. No Blog/Changelog/Status/Newsletter workflows in Phase 1.

## Related

- Screen specs: `phase-1-ui-pages.md`, `phase-1-ui-widgets.md`
- End-state reference: `ui-design-core.md`, `ui-design-widgets.md`
