# Phase 1 UI — Widgets

Routes and nav: `phase-1-ui-nav.md`. End-state: `ui-design-widgets.md`.

## Widgets Home

Responsive widget cards (mobile: cards only; desktop: cards default). Support:
create, publish, design, rename, copy embed, delete (kebab + confirm), clone,
share, open details.

**Visible actions:** `Publish`, `Design`. **Kebab:** view details, copy embed,
rename, clone, share, settings, delete.

**Card content:** type badge, name (wrap 2 lines before truncate), embed status,
published count, monthly views, last updated, permission-aware actions.

## Widget detail

Root answers: what widget, type, embed status, summary performance, recent content,
user actions. Header: `[ Publish ] [ Design ] [ Copy embed ] [ ... ]`. Name wraps
on mobile.

**Tabs:** Overview (summary + shortcuts), Content (announcements), Design
(theme/CSS/preview — see `suggestions/widget-designer.md`), Analytics (Phase 1
metrics), Sharing (collaborators), Settings (name, config).

Minimize API: compact widget summary first; lazy-load heavy sections.

## Creation wizard (4 steps)

1. Choose type (Announcement only selectable in Phase 1; others reserved)
2. Widget name
3. Customize appearance (design entry point)
4. Copy embed code

## Designer (WP-16)

Full-screen modal from `Design` actions. Mobile-first. Local draft state; save on
explicit Save; discard confirms unsaved changes. Design/Code modes share draft.
Preview updates client-side without server calls during edit.

## Long names

Cards, headers, designer toolbar must handle long names: wrap/truncate with
accessible full name, actions stay reachable, badges don't collide.

## Known gap (OPEN_ITEMS)

No widget lifecycle status field in Phase 1 model. No configurable max announcement
count on WidgetConfig yet.
