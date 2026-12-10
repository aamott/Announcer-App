-- Bind public RLS helper functions to the authenticated caller.
--
-- These helpers are intentionally SECURITY DEFINER so policies can evaluate
-- ownership/collaboration rows that the calling role cannot read directly. They
-- live in the PostgREST-exposed public schema for historical reasons, and
-- PostgreSQL grants EXECUTE on new functions to PUBLIC by default. Before this
-- migration an unauthenticated or signed-in caller could invoke them through
-- /rest/v1/rpc with ARBITRARY user ids, enumerating other users' widget roles
-- and admin status even though the result was only meant for policy evaluation.
--
-- Every legitimate policy call passes auth.uid() as p_user_id. Binding the
-- parameter to auth.uid() therefore preserves policy behavior exactly while
-- making arbitrary third-party probes useless: callers can ask only about
-- themselves. widget_role_of keeps the tombstone-aware body introduced by
-- 20261207230859_widget_lifecycle.sql; do not reintroduce the older non-
-- tombstone-aware implementation when editing this function.
--
-- CREATE OR REPLACE is idempotent by construction. EXECUTE remains available
-- because policy evaluation runs as the querying role; revoking it would break
-- the policies themselves. Exposure is now safe because the functions disclose
-- only caller-visible facts about the caller.

create or replace function public.widget_role_of(p_widget_id uuid, p_user_id uuid)
returns widget_role
language sql
stable
security definer
set search_path = public
as $$
  select case
    -- Cross-user lookup is never legitimate for this exposed helper. Policies
    -- always evaluate the current caller, so anything else is an enumeration
    -- attempt and must not execute the privileged membership query.
    when p_user_id is distinct from auth.uid() then null
    when exists (
      select 1 from public.widgets w
      where w.id = p_widget_id
        and w.owner_id = p_user_id
        and w.deleted_at is null
    ) then 'owner'::widget_role
    else (
      select c.role
      from public.widget_collaborators c
      join public.widgets w on w.id = c.widget_id
      where c.widget_id = p_widget_id
        and c.user_id = p_user_id
        and c.accepted = true
        and w.deleted_at is null
      limit 1
    )
  end;
$$;

create or replace function public.has_widget_capability(
  p_widget_id uuid,
  p_user_id uuid,
  p_min_roles widget_role[]
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    p_user_id = auth.uid()
      and public.widget_role_of(p_widget_id, p_user_id) = any (p_min_roles),
    false
  );
$$;

create or replace function public.is_admin(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    p_user_id = auth.uid()
      and (select u.is_admin from public.users u where u.id = p_user_id),
    false
  );
$$;

-- Ask PostgREST to reload schema/privilege metadata when this migration is
-- applied outside the normal Supabase migration tooling.
notify pgrst, 'reload schema';
