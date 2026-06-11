-- Row Level Security for AnnounceIt Phase 1.
-- Mirrors the permission matrix in @announceit/permissions. Server-side is the
-- authoritative enforcement layer; the client is never trusted.

-- ---------------------------------------------------------------------------
-- Helper: the effective role a user holds on a widget.
-- Owner is derived from widgets.owner_id. Collaborators must have accepted.
-- ---------------------------------------------------------------------------
create or replace function public.widget_role_of(p_widget_id uuid, p_user_id uuid)
returns widget_role
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (
      select 1 from public.widgets w
      where w.id = p_widget_id and w.owner_id = p_user_id
    ) then 'owner'::widget_role
    else (
      select c.role
      from public.widget_collaborators c
      where c.widget_id = p_widget_id
        and c.user_id = p_user_id
        and c.accepted = true
      limit 1
    )
  end;
$$;

-- Convenience predicates used by policies.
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
  select public.widget_role_of(p_widget_id, p_user_id) = any (p_min_roles);
$$;

create or replace function public.is_admin(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select u.is_admin from public.users u where u.id = p_user_id), false);
$$;

-- ---------------------------------------------------------------------------
-- Enable RLS on all tables.
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.widgets enable row level security;
alter table public.widget_collaborators enable row level security;
alter table public.announcements enable row level security;
alter table public.subscriptions enable row level security;
alter table public.usage_events enable row level security;
alter table public.audit_logs enable row level security;
alter table public.notifications enable row level security;

-- ---------------------------------------------------------------------------
-- users: a user sees/updates only their own profile; admins read all.
-- ---------------------------------------------------------------------------
create policy users_select_self on public.users
  for select using (id = auth.uid() or public.is_admin(auth.uid()));
create policy users_update_self on public.users
  for update using (id = auth.uid()) with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- widgets: any member can read; only owner can mutate config/delete; editors
-- can update config (enforced more granularly in app + announcements policies).
-- ---------------------------------------------------------------------------
create policy widgets_select_member on public.widgets
  for select using (
    public.widget_role_of(id, auth.uid()) is not null or public.is_admin(auth.uid())
  );
create policy widgets_insert_owner on public.widgets
  for insert with check (owner_id = auth.uid());
create policy widgets_update_config on public.widgets
  for update using (
    public.has_widget_capability(id, auth.uid(), array['owner','editor']::widget_role[])
  )
  with check (
    public.has_widget_capability(id, auth.uid(), array['owner','editor']::widget_role[])
  );
create policy widgets_delete_owner on public.widgets
  for delete using (
    public.has_widget_capability(id, auth.uid(), array['owner']::widget_role[])
  );

-- ---------------------------------------------------------------------------
-- widget_collaborators: members can read; only owner manages collaborators.
-- ---------------------------------------------------------------------------
create policy collaborators_select_member on public.widget_collaborators
  for select using (
    public.widget_role_of(widget_id, auth.uid()) is not null
    or user_id = auth.uid()
    or public.is_admin(auth.uid())
  );
create policy collaborators_manage_owner on public.widget_collaborators
  for all using (
    public.has_widget_capability(widget_id, auth.uid(), array['owner']::widget_role[])
    -- allow an invitee to accept their own pending invite
    or user_id = auth.uid()
  )
  with check (
    public.has_widget_capability(widget_id, auth.uid(), array['owner']::widget_role[])
    or user_id = auth.uid()
  );

-- ---------------------------------------------------------------------------
-- announcements: members read; announcement_manager/editor/owner write.
-- ---------------------------------------------------------------------------
create policy announcements_select_member on public.announcements
  for select using (
    public.widget_role_of(widget_id, auth.uid()) is not null or public.is_admin(auth.uid())
  );
create policy announcements_write on public.announcements
  for all using (
    public.has_widget_capability(
      widget_id, auth.uid(),
      array['owner','editor','announcement_manager']::widget_role[]
    )
  )
  with check (
    public.has_widget_capability(
      widget_id, auth.uid(),
      array['owner','editor','announcement_manager']::widget_role[]
    )
  );

-- ---------------------------------------------------------------------------
-- subscriptions: owner reads/updates own; service role manages via Stripe webhook.
-- ---------------------------------------------------------------------------
create policy subscriptions_select_self on public.subscriptions
  for select using (user_id = auth.uid() or public.is_admin(auth.uid()));
create policy subscriptions_update_self on public.subscriptions
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- usage_events: widget members may read (analytics). Writes come from the
-- worker using the service role (which bypasses RLS).
-- ---------------------------------------------------------------------------
create policy usage_events_select_member on public.usage_events
  for select using (
    public.widget_role_of(widget_id, auth.uid()) is not null or public.is_admin(auth.uid())
  );

-- ---------------------------------------------------------------------------
-- audit_logs: members may read; inserts allowed for actors; NO update/delete
-- policies => immutable under RLS.
-- ---------------------------------------------------------------------------
create policy audit_logs_select_member on public.audit_logs
  for select using (
    (widget_id is not null and public.widget_role_of(widget_id, auth.uid()) is not null)
    or actor_user_id = auth.uid()
    or public.is_admin(auth.uid())
  );
create policy audit_logs_insert_actor on public.audit_logs
  for insert with check (actor_user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- notifications: a user reads only their own.
-- ---------------------------------------------------------------------------
create policy notifications_select_self on public.notifications
  for select using (user_id = auth.uid() or public.is_admin(auth.uid()));
