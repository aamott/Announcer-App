# Story: Widget deletion + lifecycle semantics

- **Epic:** `plan:launch-readiness`
- **Difficulty:** medium
- **Priority:** P0/P1 — data loss + silent embed failure

## Problem

Deleting a widget cascades away `usage_events` (billing/analytics/audit history — `on delete cascade` in migration `0001`) and leaves embedded sites with a silent no-op (embed loader swallows fetch errors). Deletion warning copy explains none of this. Related to but distinct from the status-field story (`plan:widget-lifecycle-status`).

## Decision (2026-12-03)

Use a **soft-delete tombstone** for deletion. The delete action marks the widget archived and sets `deleted_at`, hides it from customer dashboards, stops embedded rendering, and preserves billing/usage/audit history. Manual archive remains separately restorable; deleted widgets require operator help to restore. Do not hard-delete the widget row in this launch slice.

## Scope

- Decide retention: tombstone widgets vs decouple usage facts from widget rows (billing-relevant history must survive deletion)
- Deletion warning copy: what happens on customer sites, billing, analytics, collaborators
- Embed behavior for deleted widgets: contract for graceful removal (currently silent blank)

## Acceptance

- Billing/usage history survives widget deletion
- Deletion copy accurately warns users of consequences
- Embed-side behavior for deleted widgets is spec'd and implemented
- Living specs updated: `plans/features/database.md`, `plans/features/security.md`
- `npm run typecheck && npm run lint && npm run test:run` green
