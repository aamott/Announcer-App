begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(28);

select extensions.is(
  (select provolatile::text from pg_proc
   where oid = 'private.read_agent_mcp_tool(uuid,text,text,jsonb)'::regprocedure),
  's', 'MCP reads use one stable snapshot for authorization and content'
);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
  ('a9100000-0000-0000-0000-000000000001', 'agent-owner@example.test', '{}', '{}'),
  ('a9100000-0000-0000-0000-000000000002', 'agent-other@example.test', '{}', '{}');
update public.subscriptions set tier = 'standard' where user_id = 'a9100000-0000-0000-0000-000000000001';
insert into public.widgets (id, owner_id, type, name) values
  ('a9200000-0000-0000-0000-000000000001', 'a9100000-0000-0000-0000-000000000001', 'blog', 'Changelog'),
  ('a9200000-0000-0000-0000-000000000002', 'a9100000-0000-0000-0000-000000000001', 'callout', 'Notice'),
  ('a9200000-0000-0000-0000-000000000003', 'a9100000-0000-0000-0000-000000000002', 'announcement', 'Other');

select public.issue_agent_pilot_connection(
  'a9300000-0000-0000-0000-000000000001', 'a9100000-0000-0000-0000-000000000001',
  'Release editor', repeat('a', 64), true,
  array['a9200000-0000-0000-0000-000000000001', 'a9200000-0000-0000-0000-000000000002']::uuid[]
);
select public.issue_agent_pilot_connection(
  'a9300000-0000-0000-0000-000000000002', 'a9100000-0000-0000-0000-000000000001',
  'Reader', repeat('b', 64), false, array['a9200000-0000-0000-0000-000000000001']::uuid[]
);
create function pg_temp.agent(op text, input jsonb default '{}'::jsonb)
returns jsonb language sql as $$
  select public.run_agent_mcp_tool('a9300000-0000-0000-0000-000000000001', repeat('a', 64), op, input);
$$;
create function pg_temp.preview(widget uuid, use_public boolean default false)
returns jsonb language sql as $$
  select public.get_agent_widget_design_preview(
    'a9300000-0000-0000-0000-000000000002', repeat('b', 64), widget, use_public
  );
$$;

select extensions.ok(not has_function_privilege('authenticated',
  'public.run_agent_mcp_tool(uuid,text,text,jsonb)', 'execute'), 'browser cannot invoke management tools');
select extensions.ok(not has_function_privilege('anon',
  'public.issue_agent_pilot_connection(uuid,uuid,text,text,boolean,uuid[])', 'execute'), 'anonymous sessions cannot issue connections');
select extensions.ok(not has_function_privilege('authenticated',
  'public.get_agent_widget_design_preview(uuid,text,uuid,boolean)', 'execute'), 'browser cannot bypass preview authorization');
select extensions.ok(has_function_privilege('service_role',
  'public.get_agent_widget_design_preview(uuid,text,uuid,boolean)', 'execute'), 'API service can authorize a snapshot');
select extensions.ok(not has_table_privilege('service_role',
  'private.agent_connections', 'select'), 'credentials can only be accessed through the approved RPCs');
select extensions.ok(not has_column_privilege('authenticated',
  'public.announcements', 'agent_connection_name', 'insert,update'), 'browser cannot forge agent attribution');

select extensions.is(jsonb_array_length(pg_temp.agent('list_widgets')->'items'), 2, 'only granted widgets are listed');
select extensions.is(pg_temp.agent('get_embed', '{"widgetId":"a9200000-0000-0000-0000-000000000003"}')->>'code',
  'unavailable', 'widget belonging to another account is hidden');
select extensions.is(pg_temp.preview('a9200000-0000-0000-0000-000000000003', true)->>'code',
  'unavailable', 'another account cannot export the design');
select extensions.is(pg_temp.preview('a9200000-0000-0000-0000-000000000002')->>'code',
  'unavailable', 'a connection cannot read another widget owned by the same account');
select extensions.is(pg_temp.agent('list_entries', '{"widgetId":"a9200000-0000-0000-0000-000000000002"}')->>'code',
  'unsupported_widget', 'Callout does not accept feed tools');

create temp table agent_test_draft as
select pg_temp.agent('create_draft',
  '{"widgetId":"a9200000-0000-0000-0000-000000000001","title":"Release","body":"Details","idempotencyKey":"a9400000-0000-0000-0000-000000000001"}') as result;
select extensions.is((select result->>'state' from agent_test_draft), 'draft', 'create inserts an unpublished draft');
select extensions.is((select agent_connection_name from public.announcements where widget_id =
  'a9200000-0000-0000-0000-000000000001'), 'Release editor', 'draft attribution is persisted');
select extensions.is(pg_temp.agent('create_draft',
  '{"widgetId":"a9200000-0000-0000-0000-000000000001","title":"Release","body":"Details","idempotencyKey":"a9400000-0000-0000-0000-000000000001"}')->>'id',
  (select result->>'id' from agent_test_draft), 'identical retry preserves the ID');
select extensions.is(pg_temp.agent('create_draft',
  '{"widgetId":"a9200000-0000-0000-0000-000000000001","title":"Other","body":"Details","idempotencyKey":"a9400000-0000-0000-0000-000000000001"}')->>'code',
  'conflict', 'a create key cannot be used for different content');
select extensions.is(jsonb_array_length(pg_temp.agent('list_entries',
  '{"widgetId":"a9200000-0000-0000-0000-000000000001"}')->'items'), 1, 'current connection can see its draft');
select extensions.is(jsonb_array_length(public.run_agent_mcp_tool(
  'a9300000-0000-0000-0000-000000000002', repeat('b', 64), 'list_entries',
  '{"widgetId":"a9200000-0000-0000-0000-000000000001"}')->'items'), 0,
  'a second connection cannot see the first connection draft');
select extensions.is(public.run_agent_mcp_tool('a9300000-0000-0000-0000-000000000002', repeat('b', 64), 'create_draft',
  '{"widgetId":"a9200000-0000-0000-0000-000000000001"}')->>'code', 'read_only', 'reader cannot write');
select extensions.is(pg_temp.agent('create_draft', jsonb_build_object(
  'widgetId', 'a9200000-0000-0000-0000-000000000001', 'title', 'Large', 'body', repeat('é', 4100),
  'idempotencyKey', 'a9400000-0000-0000-0000-000000000002'))->>'code',
  'invalid_content', 'draft size limit includes UTF-8 encoding');

set local role authenticated;
set local request.jwt.claim.sub = 'a9100000-0000-0000-0000-000000000001';
update public.announcements set title = 'Human edit' where widget_id = 'a9200000-0000-0000-0000-000000000001';
reset role;
select extensions.is(pg_temp.agent('update_draft', jsonb_build_object(
  'widgetId', 'a9200000-0000-0000-0000-000000000001',
  'entryId', result->>'id', 'expectedVersion', result->>'version', 'body', 'Agent edit'))->>'code',
  'conflict', 'an agent update cannot overwrite a browser edit') from agent_test_draft;
select extensions.is(pg_temp.agent('update_draft', jsonb_build_object(
  'widgetId', 'a9200000-0000-0000-0000-000000000001', 'entryId', id, 'expectedVersion', agent_revision,
  'body', 'Reviewed agent edit'))->>'body', 'Reviewed agent edit', 'current version updates the draft')
  from public.announcements where widget_id = 'a9200000-0000-0000-0000-000000000001';

update public.widgets set status = 'active', config = config || '{"restrictedMessage":"Private setting"}'
where id = 'a9200000-0000-0000-0000-000000000001';
insert into public.announcements (widget_id, title, content, published, starts_at) values
  ('a9200000-0000-0000-0000-000000000001', 'Public now', 'Details', true, now()),
  ('a9200000-0000-0000-0000-000000000001', 'Future', 'Details', true, now() + interval '1 day');
select extensions.ok(not (pg_temp.preview('a9200000-0000-0000-0000-000000000001')->'config' ? 'restrictedMessage'),
  'read-only connection receives design fields only');
select extensions.is(pg_temp.preview('a9200000-0000-0000-0000-000000000001')->'entries',
  '[]'::jsonb, 'sample preview returns no saved content');
select extensions.is(pg_temp.preview('a9200000-0000-0000-0000-000000000001', true)->'entries',
  '[{"title":"Public now","content":"Details"}]'::jsonb, 'public snapshot excludes drafts and future content');
select public.revoke_agent_pilot_connection('a9300000-0000-0000-0000-000000000002');
select extensions.is(pg_temp.preview('a9200000-0000-0000-0000-000000000001', true)->>'code',
  'unauthorized', 'revoked connection cannot export snapshots');

update public.widgets set owner_id = 'a9100000-0000-0000-0000-000000000002'
where id = 'a9200000-0000-0000-0000-000000000001';
update public.widgets set owner_id = 'a9100000-0000-0000-0000-000000000001'
where id = 'a9200000-0000-0000-0000-000000000001';
select extensions.is(pg_temp.agent('get_embed',
  '{"widgetId":"a9200000-0000-0000-0000-000000000001"}')->>'code', 'unavailable', 'transfer-back does not restore the grant');
select public.revoke_agent_pilot_connection('a9300000-0000-0000-0000-000000000001');
select extensions.is(pg_temp.agent('list_widgets')->>'code', 'unauthorized', 'revocation takes effect on the next data call');

select * from extensions.finish();
rollback;
