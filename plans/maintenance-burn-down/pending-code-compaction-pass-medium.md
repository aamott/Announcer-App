# Story: Compact selected code without behavior changes

- **Epic:** `plan:maintenance-burn-down`
- **Difficulty:** medium

## Goal

Reduce real duplication and structural weight in a few high-value areas while preserving readability and behavior.

## Scope

- Use the `compact-code` workflow on bounded files/areas selected from review findings and `plans/REFACTOR-BACKLOG.md`.
- Prioritize backend/shared logic first; take large UI files only when the review shows a clear, small extraction or deduplication.
- Keep comments that explain invariants, trust boundaries, and non-obvious choices.
- Avoid broad rewrites, behavior changes, and line-count-only reductions.

## Acceptance

- Each compacted area has a concrete before/after reduction in duplication or unnecessary structure without reduced clarity.
- Types remain precise and no suppression comments or weakened rules are introduced.
- Focused checks and `npm run verify` pass.
- Completed backlog entries are removed or updated in `plans/REFACTOR-BACKLOG.md`.
