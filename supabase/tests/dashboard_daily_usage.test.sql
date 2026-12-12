-- Run after migrations with `supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
set local time zone 'America/Denver';

select extensions.plan(10);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
  ('f4100000-0000-0000-0000-000000000001', 'daily-owner@example.test', '{}'::jsonb, '{}'::jsonb),
  ('f4100000-0000-0000-0000-000000000002', 'daily-collaborator@example.test', '{}'::jsonb, '{}'::jsonb),
  ('f4100000-0000-0000-0000-000000000003', 'daily-invitee@example.test', '{}'::jsonb, '{}'::jsonb);

update public.subscriptions set tier = 'standard', status = 'active'
where user_id = 'f4100000-0000-0000-0000-000000000001';

insert into public.widgets (id, owner_id, type, name) values
  ('f4200000-0000-0000-0000-000000000001', 'f4100000-0000-0000-0000-000000000001', 'announcement', 'Shared'),
  ('f4200000-0000-0000-0000-000000000002', 'f4100000-0000-0000-0000-000000000002', 'announcement', 'Private');

insert into public.widget_collaborators (widget_id, user_id, role, accepted, accepted_at) values
  ('f4200000-0000-0000-0000-000000000001', 'f4100000-0000-0000-0000-000000000002', 'viewer', true, now()),
  ('f4200000-0000-0000-0000-000000000001', 'f4100000-0000-0000-0000-000000000003', 'viewer', false, null);

-- Cross both the REST row cap in raw events and two cursor boundaries in daily totals.
insert into public.usage_events (widget_id, occurred_at, view_count)
select 'f4200000-0000-0000-0000-000000000001', '2026-12-01 23:59:59+00', 2
from generate_series(1, 1200);
insert into public.usage_events (widget_id, occurred_at)
select 'f4200000-0000-0000-0000-000000000001', '2026-12-02 00:00:00+00'::timestamptz + day * interval '24 hours'
from generate_series(0, 1000) as day;
insert into public.usage_events (widget_id, occurred_at)
values ('f4200000-0000-0000-0000-000000000002', '2026-12-01 23:59:59+00');

select extensions.ok(
  not has_function_privilege('anon', 'public.list_widget_usage_days(uuid,date,uuid,date)', 'EXECUTE'),
  'anonymous clients cannot call the analytics endpoint'
);
select extensions.ok(
  not has_table_privilege('authenticated', 'private.widget_usage_daily', 'INSERT, UPDATE, DELETE'),
  'authenticated clients cannot change analytics totals'
);

set local role authenticated;
set local request.jwt.claim.sub = 'f4100000-0000-0000-0000-000000000001';
select extensions.is(
  public.list_widget_usage_days()->0->>'view_count', '2400',
  'the owner sees all raw events for a UTC day in one total'
);
select extensions.is(
  jsonb_array_length(public.list_widget_usage_days(p_widget_id => 'f4200000-0000-0000-0000-000000000002')), 0,
  'a widget filter cannot expose another owner''s widget'
);
select extensions.is(
  public.list_widget_usage_days(p_since => date '2026-12-02')->0->>'usage_date', '2026-12-02',
  'the UTC date filter includes the boundary day'
);

set local request.jwt.claim.sub = 'f4100000-0000-0000-0000-000000000002';
with recursive pages(data) as (
  select public.list_widget_usage_days()
  union all
  select public.list_widget_usage_days(
    p_after_widget => (data->499->>'widget_id')::uuid,
    p_after_day => (data->499->>'usage_date')::date
  ) from pages where jsonb_array_length(data) = 500
)
select extensions.is(
  (select sum(jsonb_array_length(data)) from pages), 1003::bigint,
  'the accepted collaborator can page through shared and owned usage past 1000 daily rows'
);

set local request.jwt.claim.sub = 'f4100000-0000-0000-0000-000000000003';
select extensions.is(public.list_widget_usage_days(), '[]'::jsonb, 'a pending invite gives no access');
reset role;

update public.widgets set deleted_at = now() where id = 'f4200000-0000-0000-0000-000000000001';
set local role authenticated;
set local request.jwt.claim.sub = 'f4100000-0000-0000-0000-000000000001';
select extensions.is(public.list_widget_usage_days(), '[]'::jsonb, 'the owner loses access to tombstoned usage');
set local request.jwt.claim.sub = 'f4100000-0000-0000-0000-000000000002';
select extensions.is(jsonb_array_length(public.list_widget_usage_days()), 1, 'a collaborator loses access to tombstoned usage');
reset role;

update public.users set is_admin = true where id = 'f4100000-0000-0000-0000-000000000003';
set local role authenticated;
set local request.jwt.claim.sub = 'f4100000-0000-0000-0000-000000000003';
select extensions.is(
  public.list_widget_usage_days(p_widget_id => 'f4200000-0000-0000-0000-000000000001')->0->>'view_count',
  '2400',
  'an operator retains existing access to tombstoned usage'
);
reset role;

select * from extensions.finish();
rollback;
