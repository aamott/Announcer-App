-- Atomic, quota-enforced widget ownership transfer.
--
-- The former API sequence updated widgets.owner_id, deleted the recipient's
-- collaborator row, inserted the prior owner, and wrote audit state as separate
-- PostgREST requests. Any failure after step one left ownership changed without
-- the required membership/audit reconciliation, and the recipient's tier quotas
-- were never evaluated as one transfer-level invariant. This migration makes
-- the database function the transaction boundary: validation, locking, widget
-- ownership, collaborator reconciliation, quota enforcement, and the audit row
-- commit or roll back together.
--
-- The RPC is deliberately public only because PostgREST cannot call functions
-- in unexposed schemas. It is not browser-callable: EXECUTE is granted only to
-- service_role. Stable ownership_transfer_* messages are machine-matchable by
-- the API worker and intentionally disclose no PostgreSQL detail/hint text.

-- Shared tier-limit helpers. These keep the transfer RPC and the existing
-- insert-trigger backstops from diverging. Unknown/missing tiers fail closed to
-- free, matching the existing quota triggers and TIER_LIMITS in packages/types.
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
    else 2
  end;
$$;

create or replace function private.max_collaborators_for_tier(p_tier text)
returns integer
language sql
immutable
security invoker
set search_path = ''
as $$
  select case coalesce(p_tier, 'free')
    when 'premium' then null::integer
    when 'standard' then 5
    else 1
  end;
$$;

-- Single entitlement seam used by the quota triggers and transfer RPC. The
-- status parameter is accepted here so the later subscription-status migration
-- can change entitlement semantics in one place without replacing every
-- dependent trigger/RPC body. This initial definition preserves the former
-- tier-only behavior.
create or replace function private.entitled_tier_for_status(p_tier text, p_status text)
returns text
language sql
immutable
security invoker
set search_path = ''
as $$
  select coalesce(p_tier, 'free');
$$;

revoke execute on function private.max_widgets_for_tier(text) from public;
grant execute on function private.max_widgets_for_tier(text)
  to anon, authenticated, service_role;

revoke execute on function private.max_collaborators_for_tier(text) from public;
grant execute on function private.max_collaborators_for_tier(text)
  to anon, authenticated, service_role;


revoke execute on function private.entitled_tier_for_status(text, text) from public;
grant execute on function private.entitled_tier_for_status(text, text)
  to anon, authenticated, service_role;

-- Refactor the existing trigger bodies to consume the shared helpers while
-- preserving their external behavior and machine-matchable tier_limit_exceeded
-- messages exactly. The triggers remain the backstop for direct widget creation
-- and raced collaborator inserts.
create or replace function public.enforce_widget_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_tier text;
  widget_limit integer;
  current_count integer;
begin
  -- Serialize concurrent inserts for this owner until transaction end.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(new.owner_id::text));

  select private.entitled_tier_for_status(s.tier::text, s.status::text)
    into owner_tier
    from public.subscriptions s
   where s.user_id = new.owner_id;

  owner_tier := coalesce(owner_tier, 'free');
  widget_limit := private.max_widgets_for_tier(owner_tier);

  select count(*)
    into current_count
    from public.widgets w
   where w.owner_id = new.owner_id
     and w.deleted_at is null;

  if current_count >= widget_limit then
    raise exception 'tier_limit_exceeded: % plan allows at most % widgets',
      owner_tier, widget_limit
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create or replace function public.enforce_collaborator_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  widget_owner uuid;
  owner_tier text;
  seat_limit integer;
  current_count integer;
begin
  -- Serialize concurrent collaborator inserts for this widget until
  -- transaction end, so racing invites cannot both pass the count check.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(new.widget_id::text));

  -- The seat limit comes from the widget OWNER's tier, never the invitee's:
  -- collaborators consume the owner's plan entitlement.
  select w.owner_id
    into widget_owner
    from public.widgets w
   where w.id = new.widget_id;

  -- A missing widget violates the foreign key anyway; let the FK raise it.
  if widget_owner is null then
    return new;
  end if;

  select private.entitled_tier_for_status(s.tier::text, s.status::text)
    into owner_tier
    from public.subscriptions s
   where s.user_id = widget_owner;

  owner_tier := coalesce(owner_tier, 'free');
  seat_limit := private.max_collaborators_for_tier(owner_tier);

  -- premium is unlimited (null), so no check runs.
  if seat_limit is null then
    return new;
  end if;

  -- Pending invitations consume seats: count every row, accepted or not.
  select count(*)
    into current_count
    from public.widget_collaborators c
   where c.widget_id = new.widget_id;

  if current_count >= seat_limit then
    raise exception 'tier_limit_exceeded: % plan allows at most % collaborators per widget',
      owner_tier, seat_limit
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

create or replace function public.transfer_widget_ownership(
  p_widget_id uuid,
  p_actor_user_id uuid,
  p_new_owner_user_id uuid,
  p_confirmed boolean
)
returns table (
  widget_id uuid,
  previous_owner_id uuid,
  new_owner_id uuid,
  previous_owner_new_role public.widget_role,
  collaborator_count integer
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid;
  v_deleted_at timestamptz;
  v_target_membership_id uuid;
  v_target_accepted boolean;
  v_prior_membership_id uuid;
  v_owner_tier text;
  v_widget_limit integer;
  v_seat_limit integer;
  v_widget_count integer;
  v_collaborator_count integer;
  v_resulting_collaborator_count integer;
begin
  if p_widget_id is null
     or p_actor_user_id is null
     or p_new_owner_user_id is null
     or p_confirmed is null then
    raise exception 'ownership_transfer_invalid_input' using errcode = 'P0001';
  end if;

  if p_confirmed is distinct from true then
    raise exception 'ownership_transfer_not_confirmed' using errcode = 'P0001';
  end if;

  -- Lock the widget first. Concurrent transfers serialize here, and the loser
  -- re-reads the post-transfer owner instead of acting on a stale pre-check.
  select w.owner_id, w.deleted_at
    into v_owner_id, v_deleted_at
    from public.widgets w
   where w.id = p_widget_id
   for update;

  if not found then
    raise exception 'ownership_transfer_widget_not_found' using errcode = 'P0001';
  end if;

  if v_deleted_at is not null then
    raise exception 'ownership_transfer_widget_tombstoned' using errcode = 'P0001';
  end if;

  if v_owner_id <> p_actor_user_id then
    raise exception 'ownership_transfer_actor_not_owner' using errcode = 'P0001';
  end if;

  if p_new_owner_user_id = v_owner_id then
    raise exception 'ownership_transfer_target_is_current_owner' using errcode = 'P0001';
  end if;

  -- Use exactly the key derivation already used by the quota triggers. This
  -- serializes transfer seat accounting with concurrent invite inserts, and
  -- target-owner accounting with concurrent widget creation/transfers.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_widget_id::text));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_new_owner_user_id::text));

  if not exists (select 1 from public.users u where u.id = p_new_owner_user_id) then
    raise exception 'ownership_transfer_target_user_not_found' using errcode = 'P0001';
  end if;

  -- Ownership may move only to an already-active collaborator. Lock the row so
  -- a concurrent removal/acceptance change cannot slip between validation and
  -- mutation inside this transaction.
  select c.id, c.accepted
    into v_target_membership_id, v_target_accepted
    from public.widget_collaborators c
   where c.widget_id = p_widget_id
     and c.user_id = p_new_owner_user_id
   for update;

  if not found or v_target_accepted is distinct from true then
    raise exception 'ownership_transfer_target_not_accepted_collaborator' using errcode = 'P0001';
  end if;

  -- Legacy/pre-hardening data may already contain a row for the current owner.
  -- Reconcile it explicitly instead of relying on INSERT ... ON CONFLICT: the
  -- quota trigger fires before conflict resolution and could falsely reject a
  -- valid boundary transfer.
  select c.id
    into v_prior_membership_id
    from public.widget_collaborators c
   where c.widget_id = p_widget_id
     and c.user_id = p_actor_user_id
   for update;

  select private.entitled_tier_for_status(s.tier::text, s.status::text)
    into v_owner_tier
    from public.subscriptions s
   where s.user_id = p_new_owner_user_id;
  v_owner_tier := coalesce(v_owner_tier, 'free');

  -- Widget quota: drafts and archived widgets count, tombstones do not. The
  -- transferred widget is not currently owned by the target, hence +1.
  v_widget_limit := private.max_widgets_for_tier(v_owner_tier);
  select count(*)
    into v_widget_count
    from public.widgets w
   where w.owner_id = p_new_owner_user_id
     and w.deleted_at is null;

  if v_widget_count + 1 > v_widget_limit then
    raise exception 'ownership_transfer_widget_quota_exceeded' using errcode = 'P0001';
  end if;

  -- Seat quota: pending and accepted rows count. Normally deleting the target
  -- and inserting the prior owner is count-neutral; when a legacy prior-owner
  -- row already exists, updating it instead means the target deletion reduces
  -- the final count by one.
  select count(*)
    into v_collaborator_count
    from public.widget_collaborators c
   where c.widget_id = p_widget_id;

  v_resulting_collaborator_count := v_collaborator_count - 1;
  if v_prior_membership_id is null then
    v_resulting_collaborator_count := v_resulting_collaborator_count + 1;
  end if;

  v_seat_limit := private.max_collaborators_for_tier(v_owner_tier);
  if v_seat_limit is not null and v_resulting_collaborator_count > v_seat_limit then
    raise exception 'ownership_transfer_collaborator_quota_exceeded' using errcode = 'P0001';
  end if;

  update public.widgets w
     set owner_id = p_new_owner_user_id,
         updated_at = pg_catalog.now()
   where w.id = p_widget_id;

  delete from public.widget_collaborators c
   where c.id = v_target_membership_id;

  if v_prior_membership_id is null then
    insert into public.widget_collaborators (
      widget_id,
      user_id,
      role,
      accepted,
      accepted_at
    ) values (
      p_widget_id,
      p_actor_user_id,
      'editor'::public.widget_role,
      true,
      pg_catalog.now()
    );
  else
    update public.widget_collaborators c
       set role = 'editor'::public.widget_role,
           accepted = true,
           accepted_at = coalesce(c.accepted_at, pg_catalog.now())
     where c.id = v_prior_membership_id;
  end if;

  insert into public.audit_logs (
    widget_id,
    actor_user_id,
    action,
    metadata
  ) values (
    p_widget_id,
    p_actor_user_id,
    'ownership.transferred'::public.audit_action,
    pg_catalog.jsonb_build_object(
      'previousOwnerId', p_actor_user_id,
      'newOwnerId', p_new_owner_user_id,
      'previousOwnerNewRole', 'editor'
    )
  );

  widget_id := p_widget_id;
  previous_owner_id := p_actor_user_id;
  new_owner_id := p_new_owner_user_id;
  previous_owner_new_role := 'editor'::public.widget_role;
  collaborator_count := v_resulting_collaborator_count;
  return next;
end;
$$;

-- The worker must call this through public PostgREST, but browsers must not.
-- Revoke the PostgreSQL default PUBLIC grant and the exposed client roles
-- explicitly; only the service role may invoke the privileged transaction.
revoke execute on function public.transfer_widget_ownership(uuid, uuid, uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.transfer_widget_ownership(uuid, uuid, uuid, boolean)
  to service_role;

notify pgrst, 'reload schema';
