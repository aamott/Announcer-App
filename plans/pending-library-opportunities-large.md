# Epic: Library and Boundary Improvements

Investigate a small set of potential library-backed improvements that may improve runtime safety or simplify dashboard data handling. This is not a release gate.

## Workflow

Start with `plan:library-opportunity-discovery`. Review the findings with the user and decide which candidates are worthwhile before implementation. The remaining stories are proposals; do not treat them as approved implementation work until that review.

## Stories

- `plan:library-opportunity-discovery` — assess value and tradeoffs with the user.
- `plan:runtime-schema-validation` — validate API inputs and selected external data at runtime.
- `plan:supabase-generated-types` — align compile-time database types with migrations.
- `plan:dashboard-server-state` — assess shared query and cache handling in the dashboard.
- `plan:sandboxed-widget-rendering` — investigate iframe isolation for collaborator CSS.

## Constraints

- Preserve the existing trust boundaries, role checks, billing decisions, and API ownership of privileged mutations.
- Prefer incremental improvements over broad rewrites; keep edge-worker bundles and failure behavior in view.
- Do not treat a CSS parser or sanitizer as equivalent to iframe isolation.

## Related specs

- `plans/features/auth.md`
- `plans/features/database.md`
- `plans/features/infrastructure.md`
- `plans/features/security.md`
