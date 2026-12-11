# Story: Generate database types from Supabase schema

- **Epic:** `plan:library-opportunities`
- **Difficulty:** small

## Goal

Make Supabase client queries and writes compile against the database schema represented by the repository's migrations.

## Scope

- Generate and commit TypeScript database definitions from the local schema/migrations.
- Parameterize the shared browser Supabase client with the generated `Database` type.
- Replace overlapping hand-written row shapes where doing so improves consistency without changing runtime behavior.
- Keep service-role access server-only and retain the current narrow browser write surface.
- Decide how type generation stays reproducible as migrations change; do not rely on production credentials for local generation.

## Acceptance

- Dashboard/admin Supabase queries and mutations are checked against generated table, column, nullability, and insert/update types.
- A type mismatch in a query or write fails typecheck.
- Generated types are reproducible from the repo's schema workflow and their update process is documented.
- `plans/features/database.md` records the source of generated types and the regeneration rule.
