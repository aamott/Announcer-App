-- Contract tests for the database-side daily usage rollup.
-- Run after migrations with `supabase test db`; the whole fixture is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set local time zone 'America/Denver';

select extensions.plan(23);

-- Auth-user insertion provisions the matching public profile and subscription.
insert into auth.users (
  id,
  email,
  encrypted_password,
  email_confirmed_at,
  role,
  raw_app_meta_data,
  raw_user_meta_data
) values
  ('f1000000-0000-0000-0000-000000000001', 'rollup-owner-a@example.test', '', now(), 'authenticated', '{}'::jsonb, '{}'::jsonb),
  ('f1000000-0000-0000-0000-000000000002', 'rollup-owner-b@example.test', '', now(), 'authenticated', '{}'::jsonb, '{}'::jsonb),
  ('f1000000-0000-0000-0000-000000000003', 'rollup-owner-empty@example.test', '', now(), 'authenticated', '{}'::jsonb, '{}'::jsonb);

-- The owner fixture needs two live widgets, above the free-tier quota.
update public.subscriptions set tier = 'standard', status = 'active'
where user_id = 'f1000000-0000-0000-0000-000000000001';

insert into public.widgets (id, owner_id, type, name) values
  ('f2000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 'announcement', 'Rollup fixture one'),
  ('f2000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000001', 'announcement', 'Rollup fixture two');

-- The real transfer RPC requires the recipient to be an accepted collaborator.
insert into public.widget_collaborators (widget_id, user_id, role, accepted, accepted_at)
values (
  'f2000000-0000-0000-0000-000000000001',
  'f1000000-0000-0000-0000-000000000002',
  'editor',
  true,
  now()
);

insert into public.usage_events (id, widget_id, occurred_at, view_count) values
  ('f3000000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000001', '2026-06-01 00:00:00+00', 2),
  ('f3000000-0000-0000-0000-000000000002', 'f2000000-0000-0000-0000-000000000001', '2026-06-01 12:00:00+00', 3),
  ('f3000000-0000-0000-0000-000000000003', 'f2000000-0000-0000-0000-000000000001', '2026-06-02 00:00:00+00', 5),
  ('f3000000-0000-0000-0000-000000000004', 'f2000000-0000-0000-0000-000000000001', '2026-06-02 10:00:00+00', 7),
  ('f3000000-0000-0000-0000-000000000005', 'f2000000-0000-0000-0000-000000000002', '2026-06-01 18:00:00+00', 11);

select extensions.is(
  (select view_count from private.widget_usage_daily
   where widget_id = 'f2000000-0000-0000-0000-000000000001' and usage_date = date '2026-06-01'),
  5::bigint,
  'the UTC daily rollup aggregates events on the first day'
);
select extensions.is(
  (select view_count from private.widget_usage_daily
   where widget_id = 'f2000000-0000-0000-0000-000000000001' and usage_date = date '2026-06-02'),
  12::bigint,
  'the UTC daily rollup aggregates events on the next day'
);
select extensions.is(
  public.sum_owner_widget_views_since('f1000000-0000-0000-0000-000000000001', '2026-06-01 00:00:00+00'),
  28::bigint,
  'a period starting exactly at UTC midnight includes all current-owner widget views'
);
select extensions.is(
  public.sum_owner_widget_views_since('f1000000-0000-0000-0000-000000000001', '2026-06-01 12:00:00+00'),
  26::bigint,
  'a non-midnight period start includes the raw partial day and later rollup days'
);

-- Updating only reporting metadata must not change the event total or daily sum.
update public.usage_events set billing_reported = true
where id = 'f3000000-0000-0000-0000-000000000002';
select extensions.is(
  public.sum_owner_widget_views_since('f1000000-0000-0000-0000-000000000001', '2026-06-01 00:00:00+00'),
  28::bigint,
  'a billing_reported-only update leaves usage totals unchanged'
);

-- Event updates must reconcile the old and new daily totals exactly.
update public.usage_events set view_count = 8
where id = 'f3000000-0000-0000-0000-000000000003';
select extensions.is(
  public.sum_owner_widget_views_since('f1000000-0000-0000-0000-000000000001', '2026-06-01 00:00:00+00'),
  31::bigint,
  'changing view_count adjusts the owner total'
);
select extensions.is(
  (select view_count from private.widget_usage_daily
   where widget_id = 'f2000000-0000-0000-0000-000000000001' and usage_date = date '2026-06-02'),
  15::bigint,
  'changing view_count adjusts the matching daily bucket'
);

update public.usage_events set occurred_at = '2026-06-03 10:00:00+00'
where id = 'f3000000-0000-0000-0000-000000000004';
select extensions.is(
  public.sum_owner_widget_views_since('f1000000-0000-0000-0000-000000000001', '2026-06-01 00:00:00+00'),
  31::bigint,
  'moving an event between days preserves the period total'
);
select extensions.is(
  (select view_count from private.widget_usage_daily
   where widget_id = 'f2000000-0000-0000-0000-000000000001' and usage_date = date '2026-06-02'),
  8::bigint,
  'moving an event subtracts its count from the old day'
);
select extensions.is(
  (select view_count from private.widget_usage_daily
   where widget_id = 'f2000000-0000-0000-0000-000000000001' and usage_date = date '2026-06-03'),
  7::bigint,
  'moving an event adds its count to the new day'
);

delete from public.usage_events where id = 'f3000000-0000-0000-0000-000000000001';
select extensions.is(
  public.sum_owner_widget_views_since('f1000000-0000-0000-0000-000000000001', '2026-06-01 00:00:00+00'),
  29::bigint,
  'deleting an event subtracts its count from the period total'
);
select extensions.is(
  (select view_count from private.widget_usage_daily
   where widget_id = 'f2000000-0000-0000-0000-000000000001' and usage_date = date '2026-06-01'),
  3::bigint,
  'deleting an event adjusts the matching daily bucket'
);

-- Exercise the actual atomic transfer RPC as the trusted service role.
set local role service_role;
do $$
begin
  perform set_config(
    'test.rollup_total',
    public.sum_owner_widget_views_since('f1000000-0000-0000-0000-000000000001', '2026-06-01 00:00:00+00')::text,
    true
  );
  perform * from public.transfer_widget_ownership(
    'f2000000-0000-0000-0000-000000000001',
    'f1000000-0000-0000-0000-000000000001',
    'f1000000-0000-0000-0000-000000000002',
    true
  );
end;
$$;
reset role;

select extensions.is(current_setting('test.rollup_total'), '29', 'the worker role can read the exact usage total');
select extensions.is(
  (select owner_id::text from public.widgets where id = 'f2000000-0000-0000-0000-000000000001'),
  'f1000000-0000-0000-0000-000000000002',
  'the service role executed the atomic ownership transfer'
);
select extensions.is(
  public.sum_owner_widget_views_since('f1000000-0000-0000-0000-000000000002', '2026-06-01 00:00:00+00'),
  0::bigint,
  'the new owner starts without historical usage for the transferred widget'
);
select extensions.is(
  public.sum_owner_widget_views_since('f1000000-0000-0000-0000-000000000001', '2026-06-01 00:00:00+00'),
  29::bigint,
  'the former owner retains usage recorded before transfer'
);
select extensions.is(
  public.sum_owner_widget_views_since('f1000000-0000-0000-0000-000000000003', '2026-06-01 00:00:00+00'),
  0::bigint,
  'an owner with no widgets receives zero'
);

insert into public.usage_events (widget_id, occurred_at, view_count)
values ('f2000000-0000-0000-0000-000000000001', '2026-06-04 00:00:00+00', 2);
select extensions.is(
  public.sum_owner_widget_views_since('f1000000-0000-0000-0000-000000000002', '2026-06-01 00:00:00+00'),
  2::bigint,
  'the new owner receives usage recorded after transfer'
);

select extensions.ok(
  not has_function_privilege('anon', 'public.sum_owner_widget_views_since(uuid,timestamp with time zone)', 'EXECUTE'),
  'anon cannot execute the owner usage function'
);
select extensions.ok(
  not has_function_privilege('authenticated', 'public.sum_owner_widget_views_since(uuid,timestamp with time zone)', 'EXECUTE'),
  'authenticated cannot execute the owner usage function'
);
select extensions.ok(
  has_function_privilege('service_role', 'public.sum_owner_widget_views_since(uuid,timestamp with time zone)', 'EXECUTE'),
  'service_role can execute the owner usage function'
);
select extensions.ok(
  not has_table_privilege('anon', 'private.widget_usage_daily', 'SELECT'),
  'anon cannot read the private daily usage table'
);

delete from public.widgets where id = 'f2000000-0000-0000-0000-000000000001';
select extensions.is(
  (select count(*) from private.widget_usage_daily where widget_id = 'f2000000-0000-0000-0000-000000000001'),
  0::bigint,
  'hard deletion cascades to usage totals without recreating buckets'
);

select * from extensions.finish();
rollback;
