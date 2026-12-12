-- Launch tier widget quota.
--
-- Free is intentionally small enough to evaluate the product without becoming
-- a multi-site plan: one owned live widget. Standard/Premium keep their launch
-- allowances. This helper is shared by the direct-insert trigger and the
-- atomic ownership-transfer RPC, so replacing it updates both enforcement
-- paths without copying their locking or transaction logic forward.

create or replace function private.max_widgets_for_tier(p_tier text)
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select case coalesce(p_tier, 'free')
    when 'standard' then 5
    when 'premium' then 10
    else 1
  end;
$$;

-- ACLs survive CREATE OR REPLACE; the original migration already revoked the
-- default PUBLIC grant and limited execution to the database roles that need
-- the helper. Ask PostgREST to refresh schema/privilege metadata.
notify pgrst, 'reload schema';
