# Make sharing role consequences and errors truthful

- **Difficulty:** medium
- **Urgency:** med
- **Source:** 2026-12-09 review triage

## Problem

The sharing surface does not visibly surface the centralized editor custom-CSS power-path warning or gained/lost role consequences before invite/role-change mutations. Touch users cannot rely on `title` text. Separately, `ShareSheet` treats every non-loading/non-owner role state — including role-resolution errors — as read-only non-ownership, so a transient failure can tell an actual owner that sharing is owner-managed by someone else.

## Scope

- Use the shared role-presentation contract to show visible capability consequences and the editor custom-CSS warning at role choice/change points.
- Fail closed for privileged actions during role-load errors, but render an honest retryable permissions error rather than misstating non-ownership.
- Coordinate with `plan:invitation-owner-activation` so the rewritten Share dialog preserves the same contract rather than duplicating divergent copy.
- Confirmation focus behavior is tracked separately in `plan:confirm-button-focus-menu-semantics`.

## Acceptance

- Owners see relevant gained/lost consequences before assigning or changing roles, including the editor custom-CSS warning.
- Role-resolution errors never render as confirmed non-ownership.
- Tests cover visible warning copy and error/retry states.
- `npm run verify` passes.
