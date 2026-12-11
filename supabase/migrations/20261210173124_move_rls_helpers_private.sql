-- Move RLS helper functions out of the PostgREST-exposed public schema.
--
-- The preceding auth-binding migration made cross-user probes useless, but the
-- durable posture is stronger: these helpers exist for policy evaluation, not
-- as customer API endpoints. PostgreSQL policies reference functions by OID, so
-- ALTER FUNCTION ... SET SCHEMA preserves every existing policy dependency;
-- CREATE OR REPLACE then rewrites the late-bound SQL bodies with fully
-- schema-qualified references. Do not drop/recreate the functions: dependent
-- policies would be dropped with them.
--
-- EXECUTE is intentionally re-granted to anon/authenticated because policy
-- expressions execute as the querying role. The private schema is not exposed
-- through PostgREST, so those grants enable RLS evaluation without recreating
-- public RPC endpoints.

create schema if not exists private;

revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

-- Defense in depth for future helper functions created in this schema.
alter default privileges in schema private
  revoke execute on functions from public;

alter function public.widget_role_of(uuid, uuid)
  set schema private;

alter function public.is_admin(uuid)
  set schema private;

alter function public.has_widget_capability(uuid, uuid, public.widget_role[])
  set schema private;

create or replace function private.widget_role_of(p_widget_id uuid, p_user_id uuid)
returns public.widget_role
language sql
stable
security definer
set search_path = ''
as $$
  select case
    -- This helper is only legitimate for policy evaluation of the current
    -- caller. Keep the auth binding even though the schema is private: it is
    -- defense in depth if a public wrapper or exposed schema is reintroduced.
    when p_user_id is distinct from auth.uid() then null
    when exists (
      select 1
      from public.widgets w
      where w.id = p_widget_id
        and w.owner_id = p_user_id
        and w.deleted_at is null
    ) then 'owner'::public.widget_role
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

create or replace function private.has_widget_capability(
  p_widget_id uuid,
  p_user_id uuid,
  p_min_roles public.widget_role[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    p_user_id = auth.uid()
      and private.widget_role_of(p_widget_id, p_user_id) = any (p_min_roles),
    false
  );
$$;

create or replace function private.is_admin(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    p_user_id = auth.uid()
      and (select u.is_admin from public.users u where u.id = p_user_id),
    false
  );
$$;

-- Moving a function carries its existing grants, including the PostgreSQL
-- default EXECUTE grant to PUBLIC. Make the intended matrix explicit.
revoke execute on function private.widget_role_of(uuid, uuid) from public;
grant execute on function private.widget_role_of(uuid, uuid)
  to anon, authenticated, service_role;

revoke execute on function private.has_widget_capability(uuid, uuid, public.widget_role[]) from public;
grant execute on function private.has_widget_capability(uuid, uuid, public.widget_role[])
  to anon, authenticated, service_role;

revoke execute on function private.is_admin(uuid) from public;
grant execute on function private.is_admin(uuid)
  to anon, authenticated, service_role;

notify pgrst, 'reload schema';
