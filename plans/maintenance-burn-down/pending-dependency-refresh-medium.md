# Story: Refresh outdated dependencies

- **Epic:** `plan:maintenance-burn-down`
- **Difficulty:** medium

## Goal

Bring the identified outdated dependencies to supported versions in reviewable compatibility batches.

## Scope

- Reconfirm direct and transitive update candidates from the current lockfile and registry/security data.
- Prioritize Stripe SDK, Cloudflare Workers types/tooling, and the TypeScript/ESLint toolchain identified in the dependency review.
- Separate major upgrades where their migrations or compatibility risks differ; do not update unrelated dependencies opportunistically.
- Preserve the committed lockfile and documented Node/Workers compatibility targets.

## Acceptance

- Each selected package is updated to an explicitly recorded target, or deferred with a concrete compatibility reason.
- Breaking changes are handled without weakening checks or adding suppressions.
- Relevant unit/integration checks and `npm run verify` pass for the resulting batches.
- Any new maintenance candidates are recorded in the refactor/dependency queue rather than left as untracked notes.
