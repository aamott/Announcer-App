begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(7);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
values ('f6100000-0000-0000-0000-000000000001', 'lifecycle-owner@example.test', '{}', '{}');
insert into public.widgets (id, owner_id, name)
values ('f6100000-0000-0000-0000-000000000002', 'f6100000-0000-0000-0000-000000000001', 'Lifecycle');

select extensions.ok(
  has_function_privilege('service_role', 'public.set_widget_lifecycle(uuid,uuid,text,text,timestamptz)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.set_widget_lifecycle(uuid,uuid,text,text,timestamptz)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.set_widget_lifecycle(uuid,uuid,text,text,timestamptz)', 'EXECUTE'),
  'only the service role can execute the lifecycle RPC through the Data API'
);

alter table public.audit_logs add constraint reject_lifecycle_fixture_audit
  check (widget_id <> 'f6100000-0000-0000-0000-000000000002' or metadata #>> '{lifecycle,to}' <> 'draft') not valid;

create function pg_temp.change_lifecycle(expected text, next text, deleted timestamptz default null)
returns boolean language sql as $$
  select public.set_widget_lifecycle(
    'f6100000-0000-0000-0000-000000000002', 'f6100000-0000-0000-0000-000000000001',
    expected, next, deleted
  );
$$;

set local role service_role;
select extensions.throws_ok($$select pg_temp.change_lifecycle('active', 'draft')$$,
  '23514', null, 'a failed audit insert rejects the transition');
select extensions.is(
  (select status from public.widgets where id = 'f6100000-0000-0000-0000-000000000002'),
  'active', 'audit failure rolls back the widget update'
);
select extensions.is(pg_temp.change_lifecycle('draft', 'archived'), false,
  'a conflicting state rejects the transition');
select extensions.is(pg_temp.change_lifecycle('active', 'archived', now()), true,
  'a matching transition can tombstone the widget');
select extensions.is(pg_temp.change_lifecycle('archived', 'active'), false,
  'a tombstone prevents a later transition');
select extensions.results_eq(
  $$select actor_user_id, action::text, metadata from public.audit_logs
    where widget_id = 'f6100000-0000-0000-0000-000000000002'$$,
  $$values ('f6100000-0000-0000-0000-000000000001'::uuid, 'widget.changed',
    '{"lifecycle":{"from":"active","to":"archived","deleted":true}}'::jsonb)$$,
  'only the successful transition writes an audit entry with the owner and both states'
);

reset role;
select * from extensions.finish();
rollback;
