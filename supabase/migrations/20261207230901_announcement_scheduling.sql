-- Announcement scheduling windows (plan:announcement-scheduling).
--
-- Product decisions (locked):
--   * `published` stays the draft-vs-live INTENT flag. Effective serving is
--     derived: published AND now within [starts_at, ends_at), where a NULL
--     start means "started" and a NULL end means "no automatic end".
--   * Backward compatible: every existing row has NULL windows, which the
--     runtime treats exactly as before (published alone decides serving).
--   * Inverted windows (ends_at <= starts_at when both are set) are rejected.
--
-- This migration is additive: nullable columns with no default, so no table
-- rewrite and existing rows are untouched.

-- ---------------------------------------------------------------------------
-- announcements.starts_at / announcements.ends_at
-- ---------------------------------------------------------------------------
-- Nullable timestamptz (timezone-aware per schema data-type guidelines).
-- NULL start = live immediately once published; NULL end = never ends
-- automatically. Both NULL reproduces the pre-scheduling behavior exactly.
alter table public.announcements
  add column starts_at timestamptz;

alter table public.announcements
  add column ends_at timestamptz;

-- Window sanity constraint. Postgres has no ADD CONSTRAINT IF NOT EXISTS, so
-- guard with a catalog check (idempotent, matching 0009's convention).
-- Either bound may be NULL independently; when both are set the end must be
-- strictly after the start. This is the authoritative enforcement because
-- announcement CRUD is a deliberate direct browser/PostgREST write path that
-- bypasses the API worker — the worker-side validation in apps/api mirrors
-- this rule for API-mediated flows.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'announcements_window_check'
      and conrelid = 'public.announcements'::regclass
  ) then
    alter table public.announcements
      add constraint announcements_window_check
      check (starts_at is null or ends_at is null or ends_at > starts_at);
  end if;
end $$;

-- No new indexes: serving reads are per-widget scans already covered by
-- announcements_widget_idx, and the window comparison is a cheap row filter
-- on those narrow scans (same reasoning as the lifecycle columns in 0009).

-- ---------------------------------------------------------------------------
-- Write surface decision (see plans/features/database.md invariant)
-- ---------------------------------------------------------------------------
-- starts_at/ends_at are CONTENT fields, edited alongside title/content by
-- widget members with content roles. They intentionally ride the existing
-- announcement CRUD write surface: the announcements table was never
-- column-narrowed in 0007 because every column of it is content, so the new
-- columns are browser-writable through the existing announcements_write RLS
-- policy with no privilege changes. No privileged state (billing, lifecycle,
-- audit) is affected.

-- Ask PostgREST to reload schema/privilege metadata when this migration is
-- applied outside the normal Supabase migration tooling.
notify pgrst, 'reload schema';
