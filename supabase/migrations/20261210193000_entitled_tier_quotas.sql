-- Subscription-status-aware tier entitlement for quota enforcement.
--
-- packages/billing treats only active and past_due subscriptions as carrying
-- paid-tier entitlement; canceled and incomplete mirrors are effectively free
-- until Stripe reconciles them. The atomic ownership-transfer migration
-- introduced this helper as the single entitlement seam used by the widget
-- trigger, collaborator trigger, and transfer RPC. Replacing only the helper
-- here keeps those enforcement bodies — and their locking, quota arithmetic,
-- and audit behavior — in exactly one migration instead of copying them
-- forward whenever entitlement semantics evolve.

create or replace function private.entitled_tier_for_status(p_tier text, p_status text)
returns text
language sql
immutable
security invoker
set search_path = ''
as $$
  select case
    -- Null status is the pre-status-tracking legacy case and fails open to the
    -- mirrored tier, matching packages/billing. Missing subscription rows are
    -- still coalesced to free by callers.
    when p_status is null or p_status in ('active', 'past_due') then coalesce(p_tier, 'free')
    else 'free'
  end;
$$;

-- ACLs survive CREATE OR REPLACE; the original migration already revoked the
-- default PUBLIC grant and limited execution to the database roles that need
-- the helper. Ask PostgREST to refresh schema/privilege metadata.
notify pgrst, 'reload schema';
