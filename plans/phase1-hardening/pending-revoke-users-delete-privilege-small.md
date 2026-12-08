# Story: Revoke browser DELETE privilege on users

- **Epic:** `plan:phase1-hardening`
- **Difficulty:** small
- **Urgency:** high — security/RLS hardening

## Problem

After migrations `0006`–`0009` were applied to the remote test database, verification showed that both `anon` and `authenticated` still hold table-level `DELETE` privilege on `public.users`. No `users` delete RLS policy currently exists, so deletion is blocked today, but `plans/features/database.md` requires defense in depth through narrow table/column privileges plus RLS.

## Recommendation

Create a small follow-up hardening migration that:

- Revokes `DELETE` on `public.users` from `anon` and `authenticated`.
- Audits the other application tables for unintended table-level mutation privileges held by `anon` or `authenticated`, and corrects only grants outside the intended browser write surface.
- Preserves the intended browser write surface in `plans/features/database.md`, including `users.display_name` update and the explicitly intended authenticated self-provisioning insert column grants.

## Scope

- Add one reviewable Supabase migration following the hardening style of `supabase/migrations/20261207230855_rls_hardening.sql`.
- Add or update focused verification so the privilege matrix is checked rather than inferred only from RLS behavior.
- Keep existing RLS policies and service-role mutations unchanged unless verification exposes a separate unintended grant.

## Out of scope

- Redesigning browser writes, profile provisioning, or collaborator/account deletion flows.
- Broad permission changes to `service_role` or other trusted worker credentials.

## Acceptance

- In a freshly migrated database, neither `anon` nor `authenticated` has table-level `DELETE` on `public.users`.
- Verification confirms no unintended table-level mutation privileges remain for `anon` or `authenticated` on application tables.
- Intended direct writes still pass integration verification, including `users.display_name` update and authenticated self-provisioning insert.
- `plans/features/database.md` is updated if the audit changes the documented write-surface invariant.
- `npm run typecheck && npm run lint && npm run test:run` green, plus relevant database/RLS verification.
