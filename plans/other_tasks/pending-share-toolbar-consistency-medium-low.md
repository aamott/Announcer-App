# Keep share toolbar faces truthful and valid

- **Difficulty:** medium
- **Urgency:** low
- **Source:** 2026-12-09 review triage

## Problem

`ShareEntry` fetches collaborator faces once when the header mounts, while `ShareSheet` mutations update only sheet-local state. After inviting, re-roling, or removing someone, the toolbar remains stale until remount. The avatar stack also renders list markup inside a button, producing invalid nested interactive/structural HTML.

## Scope

- Give the roster one owner or one invalidation/refetch contract shared by the toolbar and sheet; coordinate with `plan:dashboard-server-state` rather than adding a second cache/invalidation model.
- Resolve the button/list composition with a presentational non-list avatar variant or a restructured toolbar control; do not patch invalid HTML with one-off tag noise.
- Preserve the best-effort degradation for members/non-owners documented in the current implementation.

## Acceptance

- Successful share mutations are reflected in the toolbar without a full page reload.
- The rendered control is valid HTML and exposes one clear accessible action.
- Tests cover mutation refresh and the accessible structure.
- `npm run verify` passes.
