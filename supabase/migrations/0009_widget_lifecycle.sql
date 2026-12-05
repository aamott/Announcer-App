-- Widget lifecycle semantics + first-served instrumentation.
--
-- Product decisions (locked):
--   * Lifecycle states are unbillable when no content value is served.
--   * Manual archive is user-restorable; delete is a hidden soft-delete
--     tombstone that preserves usage/billing/audit history and requires
--     operator help to restore.
--   * Lifecycle transitions are owner-only and go through the trusted API
--     worker. Browser PostgREST clients must never write lifecycle columns.
--
-- This migration is additive: no rows are removed, no history is cascaded
-- away, and existing widgets backfill to 'active'.

-- ---------------------------------------------------------------------------
-- widgets.status / widgets.deleted_at / widgets.first_served_at
-- ---------------------------------------------------------------------------
-- A text column with a CHECK constraint (rather than a new enum type) keeps
-- future lifecycle values a one-line migration instead of an ALTER TYPE.
-- The NOT NULL DEFAULT 'active' backfills every existing row to 'active' in
-- the same statement (Postgres 11+ fast default; no table rewrite).
alter table public.widgets
  add column status text not null default 'active';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'widgets_status_check'
      and conrelid = 'public.widgets'::regclass
  ) then
    alter table public.widgets
      add constraint widgets_status_check
      check (status in ('active', 'draft', 'archived'));
  end if;
end $$;

-- Soft-delete tombstone. NULL = live; once set, only an operator (service
-- role) may restore. Usage/billing/audit rows are deliberately preserved.
alter table public.widgets
  add column deleted_at timestamptz;

-- Set once, out-of-band, by the widget runtime when the first real active
-- payload is served to a browser-originated embed request. The browser headers
-- used for that classification are spoofable, so this is onboarding evidence —
-- not proof of installation on a particular page and not a security boundary.
-- NULL = no verified browser-embed serve.
alter table public.widgets
  add column first_served_at timestamptz;

-- No new indexes: lifecycle reads are primary-key lookups (runtime) or
-- owner-scoped lists already covered by widgets_owner_id_idx, and the
-- deleted_at filter is a cheap row filter on those narrow scans.

-- ---------------------------------------------------------------------------
-- RLS: soft-deleted tombstones are hidden from ordinary customer reads.
-- ---------------------------------------------------------------------------
-- widget_role_of is the shared visibility/capability predicate. Returning
-- NULL for deleted widgets hides them (and their collaborator/announcement/
-- usage/audit associations) from every member-facing policy at once, while
-- admins keep their separate is_admin visibility and the service role
-- bypasses RLS entirely for operator restoration.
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

-- The owner fast-path clause bypasses widget_role_of, so it needs its own
-- deleted_at filter; otherwise owners would still see their tombstones.
drop policy if exists widgets_select_member on public.widgets;
create policy widgets_select_member on public.widgets
  for select using (
    (owner_id = (select auth.uid()) and deleted_at is null)
    or public.widget_role_of(id, (select auth.uid())) is not null
    or public.is_admin((select auth.uid()))
  );

-- ---------------------------------------------------------------------------
-- Privileges: lifecycle columns are never browser-writable.
-- ---------------------------------------------------------------------------
-- UPDATE is already column-narrow (name, config, updated_at) from 0007, so
-- status/deleted_at/first_served_at cannot be updated via PostgREST. INSERT,
-- however, is row-wide under the Supabase default grants, which would let a
-- browser client INSERT a pre-deleted or pre-statused row. Narrow INSERT to
-- exactly the columns the dashboard's create flow legitimately sends.
revoke insert on table public.widgets from anon, authenticated;
grant insert (owner_id, type, name, config)
  on table public.widgets to authenticated;

-- Hard delete is retired as a browser capability: deletion is now the
-- soft-delete tombstone written by the API worker (service role), so usage,
-- billing, and audit history can never be cascaded away by a client.
drop policy if exists widgets_delete_owner on public.widgets;
revoke delete on table public.widgets from anon, authenticated;

-- Ask PostgREST to reload schema/privilege metadata when this migration is
-- applied outside the normal Supabase migration tooling.
notify pgrst, 'reload schema';
