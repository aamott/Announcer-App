# Story: Deep review backend and data boundaries

- **Epic:** `plan:maintenance-burn-down`
- **Difficulty:** large

## Goal

Find correctness, security, reliability, and maintainability issues in privileged and public backend paths before adding features.

## Scope

- Review `apps/api`, `apps/widget-runtime`, `packages/billing`, `packages/permissions`, and relevant Supabase migrations/RLS.
- Use the `comprehensive-review` workflow to split the review into bounded areas and produce concrete, file-backed findings.
- Check trust boundaries, authorization parity, malformed inputs/provider responses, billing and usage behavior, error handling, and concurrency assumptions.
- Do not mix fixes into the review; turn confirmed findings into separate stories or immediately fix only trivial, unambiguous issues with user-visible notes.

## Acceptance

- Findings state impact, evidence, and a practical fix; false positives are resolved during review.
- High-risk findings are fixed or explicitly prioritized before feature work resumes.
- Remaining accepted findings are represented by status-visible stories with stable slugs.
- `plans/features/` specs are updated when confirmed findings change documented behavior.
