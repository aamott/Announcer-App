# Story: Burn down one focused refactor item

- **Epic:** `plan:maintenance-burn-down`
- **Difficulty:** small

## Goal

Complete one independently reviewable item from the existing refactor backlog as a maintenance-only change.

## Scope

- Pick the next item with the user after the backend review, favoring a bounded backend/shared-code item when one is available.
- Keep behavior changes out of the refactor; split any item that cannot fit one focused review.
- Update the backlog entry in the same change as the refactor.

## Acceptance

- The selected backlog item is resolved in a focused diff, or split into smaller status-visible stories with user-reviewed priority.
- Existing behavior is preserved and relevant checks plus `npm run verify` pass.
- The backlog no longer lists completed work as open debt.
