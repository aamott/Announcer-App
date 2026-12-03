# Story: Widget-scoped role resolution in dashboard

- **Epic:** `plans/pending-launch-readiness-large.md`
- **Difficulty:** medium
- **Priority:** P0 — permissions UI is wrong for every non-owner; effectively a bug

## Problem

`activeRole` in SessionContext initializes to `'owner'` and is never resolved
from actual membership in production (only the dev-only RoleSwitcher changes it).
PermissionGate therefore shows owner UI to every collaborator — editors/managers/
viewers see actions that then fail server-side. Contradicts the spec that UI
gating mirrors server rules.

## Scope

- Resolve actual per-widget role for the current user (from
  widget_collaborators membership)
- PermissionGate becomes widget-scoped, not global
- Hide/disable actions per real role

## Acceptance

- Owner/editor/announcement_manager/viewer each see correct UI per `packages/permissions` matrix
- No owner-only actions visible to non-owners
- Integration coverage for each role's dashboard experience
- Living spec updated: `plans/features/auth.md` if enforcement model clarifies
- `npm run typecheck && npm run lint && npm run test:run` green
