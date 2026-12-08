-- Security hardening for browser-reachable PostgREST paths.
--
-- RLS decides WHICH rows an authenticated user may touch, but PostgreSQL column
-- privileges decide WHICH columns may be written. Several early policies allowed
-- row-wide writes, so direct PostgREST callers could overwrite privileged fields
-- even though the dashboard UI never sends those fields. This migration keeps
-- the legitimate direct writes (profile display name and widget design/name),
-- while moving privileged mutations exclusively to service-role server paths.
--
-- The statements are intentionally idempotent: DROP POLICY IF EXISTS is used,
-- and PostgreSQL GRANT/REVOKE statements may be replayed safely.

-- ---------------------------------------------------------------------------
-- users: clients may maintain only their display name.
-- ---------------------------------------------------------------------------
-- Table-level INSERT/UPDATE grants would cover every column, including the
-- privilege/identity mirrors is_admin, email, email_verified, and created_at.
-- Remove those broad grants for API-facing roles, then grant back only the
-- narrow column sets required by the dashboard's self-healing profile insert
-- and future profile-name edits. The service role is not revoked here and
-- continues to manage privileged profile fields server-side.
revoke insert on table public.users from anon, authenticated;
revoke update on table public.users from anon, authenticated;

-- Self-healing INSERTs use ON CONFLICT DO NOTHING and may carry the mirrored
-- email_verified value, but may not carry is_admin. created_at remains
-- database-generated.
grant insert (id, email, display_name, email_verified)
  on table public.users to authenticated;

-- Profile editing is limited to display_name. email, email_verified, is_admin,
-- id, and created_at are never browser-writable.
grant update (display_name)
  on table public.users to authenticated;

-- SECURITY DEFINER predicate used only to validate the fallback profile INSERT
-- against Supabase Auth. Plain authenticated roles cannot read auth.users, so
-- this mirrors the existing handle_new_user() provisioning pattern. It is SQL
-- only (no dynamic SQL) and returns a boolean rather than auth data.
create or replace function public.auth_profile_values_match(
  p_user_id uuid,
  p_email text,
  p_email_verified boolean
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_user_id = auth.uid()
    and exists (
      select 1
      from auth.users au
      where au.id = p_user_id
        and au.email = p_email
        and (au.email_confirmed_at is not null) = p_email_verified
    );
$$;

-- Defense in depth for the fallback insert policy added in 0004: even if a
-- broad column grant is accidentally restored later, a self-provisioned row
-- cannot self-grant admin. The email/verification values must also match the
-- auth.users row, preventing a missing legacy profile from being registered
-- under somebody else's email address. UPDATE remains governed by
-- users_update_self plus the display_name-only column privilege above.
drop policy if exists users_insert_self on public.users;
create policy users_insert_self on public.users
  for insert with check (
    id = auth.uid()
    and is_admin = false
    and public.auth_profile_values_match(id, email, email_verified)
  );

-- ---------------------------------------------------------------------------
-- widgets: owners/editors may change design config and name, never ownership.
-- ---------------------------------------------------------------------------
-- The dashboard directly writes {config, updated_at} and {name, updated_at}.
-- Preserve exactly those columns. owner_id, id, type, and created_at are not
-- writable through PostgREST; ownership transfer is performed by the API worker
-- using the service role after server-side validation and audit logging.
revoke update on table public.widgets from anon, authenticated;
grant update (name, config, updated_at)
  on table public.widgets to authenticated;

-- ---------------------------------------------------------------------------
-- subscriptions: Stripe/server-only mutation.
-- ---------------------------------------------------------------------------
-- Subscription rows are a mirror of Stripe state. Browser clients may SELECT
-- their own row through subscriptions_select_self, but must never choose their
-- tier, status, PAYG flag, caps, periods, or Stripe ids. Drop both self-write
-- policies (including the 0004 defensive insert fallback) and remove mutation
-- privileges as a second layer. handle_new_user() and the API worker run with
-- elevated/service permissions and are unaffected.
drop policy if exists subscriptions_update_self on public.subscriptions;
drop policy if exists subscriptions_insert_self on public.subscriptions;
revoke insert, update, delete on table public.subscriptions from anon, authenticated;

-- ---------------------------------------------------------------------------
-- widget_collaborators: collaboration mutations are API-worker-only.
-- ---------------------------------------------------------------------------
-- The dashboard's sharingApi.ts sends invite, accept, role-change, removal, and
-- ownership-transfer operations to the API worker, which uses the service role
-- and writes audit logs. No browser flow needs direct collaborator mutation.
-- Removing the single FOR ALL policy closes the invitee role/accepted takeover
-- without changing collaborator SELECT visibility.
drop policy if exists collaborators_manage_owner on public.widget_collaborators;
revoke insert, update, delete on table public.widget_collaborators from anon, authenticated;

-- ---------------------------------------------------------------------------
-- audit_logs: forensic rows are service-written only.
-- ---------------------------------------------------------------------------
-- Authenticated users retain their existing SELECT access, but arbitrary
-- client-written audit entries would destroy the value of the forensic trail.
-- The API worker inserts audit rows with the service role; there is no valid
-- browser INSERT path.
drop policy if exists audit_logs_insert_actor on public.audit_logs;
revoke insert, update, delete on table public.audit_logs from anon, authenticated;

-- Ask PostgREST to reload schema/privilege metadata when this migration is
-- applied outside the normal Supabase migration tooling.
notify pgrst, 'reload schema';
