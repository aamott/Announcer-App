-- Local development seed data for AnnounceIt.
-- Assumes corresponding auth.users rows exist (created via Supabase Auth in dev).
-- Safe to run repeatedly: uses fixed UUIDs and ON CONFLICT guards.

insert into public.users (id, email, display_name, email_verified, is_admin)
values
  ('00000000-0000-0000-0000-000000000001', 'owner@example.com', 'Demo Owner', true, false),
  ('00000000-0000-0000-0000-000000000002', 'editor@example.com', 'Demo Editor', true, false),
  ('00000000-0000-0000-0000-0000000000ad', 'admin@example.com', 'Demo Admin', true, true)
on conflict (id) do nothing;

insert into public.subscriptions (user_id, tier, status)
values ('00000000-0000-0000-0000-000000000001', 'standard', 'active')
on conflict (user_id) do nothing;

insert into public.widgets (id, owner_id, type, name)
values (
  '10000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000001',
  'announcement',
  'Main Website Announcements'
)
on conflict (id) do nothing;

insert into public.widget_collaborators (widget_id, user_id, role, accepted, accepted_at)
values (
  '10000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000002',
  'editor', true, now()
)
on conflict (widget_id, user_id) do nothing;

insert into public.announcements (widget_id, title, content, published, sort_order)
values
  ('10000000-0000-0000-0000-000000000001', 'Summer Sale', '20% off everything this week.', true, 0),
  ('10000000-0000-0000-0000-000000000001', 'Maintenance Notice', 'Scheduled maintenance Sunday 2am UTC.', true, 1)
on conflict do nothing;

-- Scheduling-window representative rows (migration 0010). Explicit ids keep
-- reseeding idempotent; window offsets are relative to now() so the rows stay
-- representative whenever the seed is applied:
--   * Winter Sale      — live inside a bounded window (started, not yet ended)
--   * Product Launch   — scheduled (published, future start)
--   * Expired Promo    — ended (published, end already passed)
--   * Quiet Draft      — unpublished draft with no window
insert into public.announcements (id, widget_id, title, content, published, starts_at, ends_at, sort_order)
values
  ('10000000-0000-0000-0000-000000000101', '10000000-0000-0000-0000-000000000001',
   'Winter Sale', 'Warm up with 15% off all week.', true,
   now() - interval '1 day', now() + interval '5 days', 2),
  ('10000000-0000-0000-0000-000000000102', '10000000-0000-0000-0000-000000000001',
   'Product Launch', 'Our biggest release yet goes live soon.', true,
   now() + interval '7 days', null, 3),
  ('10000000-0000-0000-0000-000000000103', '10000000-0000-0000-0000-000000000001',
   'Expired Promo', 'This promotion has ended.', true,
   now() - interval '30 days', now() - interval '1 day', 4),
  ('10000000-0000-0000-0000-000000000104', '10000000-0000-0000-0000-000000000001',
   'Quiet Draft', 'Work in progress — not published yet.', false,
   null, null, 5)
on conflict (id) do nothing;
