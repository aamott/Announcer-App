-- Tier quota enforcement at the database layer.
--
-- WHY database-level enforcement exists: widget creation is a DELIBERATE direct
-- browser/PostgREST write (plans/features/database.md — browser write surface
-- invariant), so the API worker never sees those inserts and cannot enforce the
-- per-tier widget cap there. Collaborator invites do flow through the API
-- worker, which already performs an application-level check, but that check is
-- a read-then-write sequence that concurrent requests can race. A BEFORE INSERT
-- trigger is the only enforcement point that covers both write paths with one
-- authoritative rule, so the caps in plans/features/billing.md and
-- plans/features/auth.md cannot be exceeded by direct API calls or races.
--
-- WHY advisory locks: the check is inherently a count-then-insert sequence, so
-- two concurrent inserts could both observe a count below the cap and both
-- succeed. pg_advisory_xact_lock serializes inserts per owner (widgets) or per
-- widget (collaborators) for the duration of the transaction; because the lock
-- is held until commit and PostgreSQL READ COMMITTED takes a fresh snapshot per
-- statement, the second transaction's count observes the first transaction's
-- committed row. The lock key is derived from the owner/widget id, so unrelated
-- inserts never block each other.
--
-- Tier limits mirror TIER_LIMITS in packages/types/src/tiers.ts, whose spec is
-- plans/features/billing.md (widgets) and plans/features/auth.md
-- (collaborators). If the tier table ever changes, all three places must move
-- together. Unknown or missing tiers fail CLOSED to the free tier because free
-- is the default tier every account is provisioned with.
--
-- Both functions are SECURITY DEFINER so they can read subscriptions/widgets
-- rows the calling role cannot (browser roles have no cross-user subscription
-- visibility); they are pure SQL/plpgsql with a fixed search_path and no
-- dynamic SQL. The statements are intentionally idempotent: CREATE OR REPLACE
-- FUNCTION and DROP TRIGGER IF EXISTS may be replayed safely.

-- ---------------------------------------------------------------------------
-- widgets: per-owner cap on live (non-tombstoned) widgets.
-- ---------------------------------------------------------------------------
-- Spec (plans/features/billing.md): drafts and archived widgets count toward
-- the cap; only soft-deleted tombstones (deleted_at set) are excluded because
-- they are hidden and customer-immutable. Limits: free 2, standard 5,
-- premium 10.
create or replace function public.enforce_widget_quota()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner_tier text;
  widget_limit integer;
  current_count integer;
begin
  -- Serialize concurrent inserts for this owner until transaction end.
  perform pg_advisory_xact_lock(hashtext(new.owner_id::text));

  select s.tier::text
    into owner_tier
    from public.subscriptions s
   where s.user_id = new.owner_id;

  -- No subscription row (or a null/unknown tier) fails closed to free, the
  -- default tier every account starts on.
  owner_tier := coalesce(owner_tier, 'free');

  -- Mirrors TIER_LIMITS.maxWidgets (packages/types/src/tiers.ts); spec is
  -- plans/features/billing.md. The else branch treats unknown tiers as free.
  widget_limit := case owner_tier
    when 'free' then 2
    when 'standard' then 5
    when 'premium' then 10
    else 2
  end;

  select count(*)
    into current_count
    from public.widgets w
   where w.owner_id = new.owner_id
     and w.deleted_at is null;

  if current_count >= widget_limit then
    -- The tier_limit_exceeded prefix is machine-matchable: the API worker maps
    -- it to the typed 409 limit response instead of a 500.
    raise exception 'tier_limit_exceeded: % plan allows at most % widgets',
      owner_tier, widget_limit
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists widgets_enforce_tier_quota on public.widgets;
create trigger widgets_enforce_tier_quota
  before insert on public.widgets
  for each row execute function public.enforce_widget_quota();

-- ---------------------------------------------------------------------------
-- widget_collaborators: per-widget seat cap from the OWNER's tier.
-- ---------------------------------------------------------------------------
-- Spec (plans/features/auth.md): the owner is not counted, but every
-- collaborator row consumes a seat regardless of accepted — pending
-- invitations consume seats. Limits: free 1, standard 5, premium unlimited.
create or replace function public.enforce_collaborator_quota()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  widget_owner uuid;
  owner_tier text;
  seat_limit integer;
  current_count integer;
begin
  -- Serialize concurrent collaborator inserts for this widget until
  -- transaction end, so racing invites cannot both pass the count check.
  perform pg_advisory_xact_lock(hashtext(new.widget_id::text));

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

  select s.tier::text
    into owner_tier
    from public.subscriptions s
   where s.user_id = widget_owner;

  -- No subscription row (or a null/unknown tier) fails closed to free.
  owner_tier := coalesce(owner_tier, 'free');

  -- Mirrors TIER_LIMITS.maxCollaborators (packages/types/src/tiers.ts); spec
  -- is plans/features/auth.md. premium is unlimited (null), so no check runs.
  if owner_tier = 'premium' then
    return new;
  end if;
  seat_limit := case owner_tier
    when 'standard' then 5
    else 1
  end;

  -- Pending invitations consume seats: count every row, accepted or not.
  select count(*)
    into current_count
    from public.widget_collaborators c
   where c.widget_id = new.widget_id;

  if current_count >= seat_limit then
    -- The tier_limit_exceeded prefix is machine-matchable: the API worker maps
    -- it to the typed 409 limit response instead of a 500.
    raise exception 'tier_limit_exceeded: % plan allows at most % collaborators per widget',
      owner_tier, seat_limit
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists widget_collaborators_enforce_tier_quota on public.widget_collaborators;
create trigger widget_collaborators_enforce_tier_quota
  before insert on public.widget_collaborators
  for each row execute function public.enforce_collaborator_quota();

-- Ask PostgREST to reload schema/privilege metadata when this migration is
-- applied outside the normal Supabase migration tooling.
notify pgrst, 'reload schema';
