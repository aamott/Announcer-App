begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(5);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
  ('f6200000-0000-0000-0000-000000000001', 'config-owner@example.test', '{}', '{}'),
  ('f6200000-0000-0000-0000-000000000002', 'config-editor@example.test', '{}', '{}'),
  ('f6200000-0000-0000-0000-000000000003', 'config-viewer@example.test', '{}', '{}');
update public.subscriptions set tier = 'standard'
where user_id = 'f6200000-0000-0000-0000-000000000001';
insert into public.widgets (id, owner_id, name, config) values
  ('f6200000-0000-0000-0000-000000000004', 'f6200000-0000-0000-0000-000000000001', 'Design', '{}');
insert into public.widget_collaborators (widget_id, user_id, role, accepted) values
  ('f6200000-0000-0000-0000-000000000004', 'f6200000-0000-0000-0000-000000000002', 'editor', true),
  ('f6200000-0000-0000-0000-000000000004', 'f6200000-0000-0000-0000-000000000003', 'viewer', true);

select extensions.ok(
  has_function_privilege('authenticated', 'public.update_widget_config(uuid,jsonb,jsonb)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.update_widget_config(uuid,jsonb,jsonb)', 'EXECUTE'),
  'only authenticated browser sessions can call the configuration RPC'
);

create function pg_temp.update_config(expected jsonb, next jsonb)
returns bigint language sql as $$
  select count(*) from public.update_widget_config('f6200000-0000-0000-0000-000000000004', expected, next);
$$;

set local role authenticated;
set local request.jwt.claim.sub = 'f6200000-0000-0000-0000-000000000003';
select extensions.is(pg_temp.update_config('{}', '{"themeId":"midnight"}'), 0::bigint,
  'viewers cannot update design through the RPC');

set local request.jwt.claim.sub = 'f6200000-0000-0000-0000-000000000002';
select extensions.is(pg_temp.update_config('{}', '{"themeId":"midnight"}'), 1::bigint,
  'editors can save design with a matching base');
select extensions.is(pg_temp.update_config('{}', '{"themeId":"default"}'), 0::bigint,
  'a stale base cannot overwrite the current design');
select extensions.throws_ok(
  $$select pg_temp.update_config('{"themeId":"midnight"}', '{"allowedDomains":["example.test"]}')$$,
  '42501', null, 'the owner-only approved-domain guard still applies'
);

reset role;
select * from extensions.finish();
rollback;
