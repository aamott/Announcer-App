-- Security hardening: revoke unintended table-level mutation privileges.
--
-- Supabase platform default privileges (GRANT ALL to anon/authenticated) left
-- table-level INSERT/UPDATE/DELETE/TRUNCATE/TRIGGER on application tables that
-- the browser write surface invariant in plans/features/database.md never
-- intends: direct browser/PostgREST writes are limited to widget creation,
-- announcement CRUD for signed-in users, users.display_name, and
-- widgets.{name, config, updated_at}. RLS currently blocks most abuse, but
-- defense in depth requires the privilege layer to match the invariant so a
-- future permissive policy cannot open an unintended write path.
--
-- The statements are intentionally idempotent: PostgreSQL REVOKE statements
-- may be replayed safely. SELECT grants, RLS policies, service_role, and
-- default privileges for future tables are deliberately untouched.

-- ---------------------------------------------------------------------------
-- users: browser roles must never delete profile rows.
-- ---------------------------------------------------------------------------
-- No user deletion flow exists: the browser write surface covers only the
-- self-provisioning column INSERT and display_name UPDATE granted in the
-- rls_hardening migration. Deletion is blocked today only because no DELETE
-- RLS policy exists; removing the table-level privilege closes the hole even
-- if such a policy is ever added by mistake.
revoke delete on table public.users from anon, authenticated;

-- ---------------------------------------------------------------------------
-- notifications and usage_events: written by trusted workers only.
-- ---------------------------------------------------------------------------
-- Notification rows are written by the email pipeline and usage rows by the
-- widget runtime, both using the service role. Neither table appears anywhere
-- in the browser write surface, so no signed-in or signed-out client may
-- insert, update, or delete them directly.
revoke insert, update, delete on table public.notifications from anon, authenticated;
revoke insert, update, delete on table public.usage_events from anon, authenticated;

-- ---------------------------------------------------------------------------
-- announcements: signed-out clients lose the CRUD grants.
-- ---------------------------------------------------------------------------
-- Announcement CRUD is a deliberate direct browser write path, but only for
-- signed-in users whose membership RLS policies scope them to their widgets.
-- The signed-out anon role has no legitimate announcement mutation path, so
-- it must not hold the table-level privileges either.
revoke insert, update, delete on table public.announcements from anon;

-- ---------------------------------------------------------------------------
-- TRUNCATE and TRIGGER are never part of any browser write surface.
-- ---------------------------------------------------------------------------
-- Supabase's default GRANT ALL included these powerful privileges on every
-- application table for both API-facing roles. No legitimate browser flow —
-- current or planned — truncates a table or fires trigger-level operations,
-- so they are revoked everywhere as unconditional defense in depth.
revoke truncate, trigger on table public.announcements from anon, authenticated;
revoke truncate, trigger on table public.audit_logs from anon, authenticated;
revoke truncate, trigger on table public.notifications from anon, authenticated;
revoke truncate, trigger on table public.subscriptions from anon, authenticated;
revoke truncate, trigger on table public.usage_events from anon, authenticated;
revoke truncate, trigger on table public.users from anon, authenticated;
revoke truncate, trigger on table public.widget_collaborators from anon, authenticated;
revoke truncate, trigger on table public.widgets from anon, authenticated;

-- Ask PostgREST to reload schema/privilege metadata when this migration is
-- applied outside the normal Supabase migration tooling.
notify pgrst, 'reload schema';
