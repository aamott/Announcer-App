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
