# Story: Widget lifecycle status field

- **Epic:** `plan:phase1-hardening`
- **Difficulty:** small
- **Urgency:** high (gates Phase 2)
- **ID:** OPI-004

## Goal

Distinguish active/draft/archived widgets beyond the current data model.

## Why gate

UI polish, but the data model change is cheaper to land before Phase 2 introduces new widget types.

## Scope

- DB migration + RLS — status column with allowed values
- Dashboard header UI reflects status
- Widget runtime behavior per status

## Decisions (2026-12-03)

- Lifecycle changes are owner-only and go through the trusted API worker; the browser does not write lifecycle columns directly.
- `draft`, `archived`, and soft-deleted tombstones are not billable because no content value is served.
- `draft` renders nothing. Archived/deleted embeds use the generic unavailable contract rather than exposing owner billing or internal state.
- Manual archive is user-restorable. Delete is a stronger hidden soft-delete tombstone (`deleted_at`) that preserves billing history and requires operator help to restore.

## Pinned semantics (was underspecified)

- **Allowed values:** `active` (default, backfill existing rows), `draft`, `archived`
- **Runtime behavior:** the widget runtime refuses to serve `draft` and `archived` widgets — `draft` renders nothing yet (not embedded / still being designed); `archived` shows the unavailable state. This is the user-facing point of the feature: a drafted or retired widget must stop rendering on customer sites.
- **RLS meaning:** status is part of the service-role-managed write surface for transitions driven by the API; browser-direct writes follow the column-grant invariant in `plans/features/database.md` (decide explicitly whether owners may flip status directly — default: yes, owner-only, since it is a lifecycle action on their own widget, but never collaborators below owner).

## Out of scope

- Status transitions beyond basic set (no scheduled publishing — Phase 2)

## Acceptance

- Status field with values `active|draft|archived`, enforced in types + DB; existing rows backfilled to `active`
- Widget runtime refuses non-active widgets per pinned semantics above
- RLS/grants respect status per pinned semantics
- Dashboard reflects status in widget card/header
- **Living spec updated:** `plans/features/database.md` (schema), `plans/features/ui-design-widgets.md` (card/header treatment)
- `npm run typecheck && npm run lint && npm run test:run` green
