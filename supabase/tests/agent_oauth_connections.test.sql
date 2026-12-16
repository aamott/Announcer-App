begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(20);

insert into auth.users (id,email,raw_app_meta_data,raw_user_meta_data) values
  ('b1100000-0000-0000-0000-000000000001', 'oauth-owner@example.test', '{}', '{}'),
  ('b1100000-0000-0000-0000-000000000002', 'oauth-other@example.test', '{}', '{}');
insert into public.widgets (id,owner_id,type,name) values
  ('b1200000-0000-0000-0000-000000000001', 'b1100000-0000-0000-0000-000000000001', 'blog','Changelog'),
  ('b1200000-0000-0000-0000-000000000002', 'b1100000-0000-0000-0000-000000000002', 'announcement','Hidden');

create function pg_temp.approve(p_widget uuid default 'b1200000-0000-0000-0000-000000000001')
returns text language sql as $$
  select public.issue_agent_oauth_connection(
    'b1300000-0000-0000-0000-000000000001', 'b1100000-0000-0000-0000-000000000001',
    'Codex', repeat('b',64), false, array[p_widget]
  );
$$;
create function pg_temp.grant_valid(p_grant text)
returns boolean language sql as $$
  select public.validate_agent_oauth_grant('b1300000-0000-0000-0000-000000000001', repeat('b',64), p_grant);
$$;
create function pg_temp.widgets()
returns jsonb language sql as $$
  select public.run_agent_mcp_tool(
    'b1300000-0000-0000-0000-000000000001', repeat('b',64), 'list_widgets', '{}');
$$;

select extensions.ok(not has_function_privilege('authenticated',
  'public.issue_agent_oauth_connection(uuid,uuid,text,text,boolean,uuid[])', 'execute'), 'the browser cannot directly issue a connection');
select extensions.ok(not has_function_privilege('anon',
  'public.list_agent_oauth_connections(uuid)', 'execute'), 'anonymous callers cannot list connections');
select extensions.is(pg_temp.approve('b1200000-0000-0000-0000-000000000002'), 'unavailable',
  'consent cannot grant a widget owned by another account');
select extensions.is(pg_temp.approve(), 'approved', 'consent creates a scoped connection');
select extensions.is(pg_temp.approve(), 'used', 'the same consent ID cannot issue twice');
select extensions.is(jsonb_array_length(public.list_agent_oauth_connections('b1100000-0000-0000-0000-000000000001')),
  0, 'an unclaimed approval does not appear as an active connection');
select extensions.ok((select expires_at <= now() + interval '10 minutes' from private.agent_connections
  where id = 'b1300000-0000-0000-0000-000000000001'), 'an unclaimed approval has a short expiry');
select extensions.ok(pg_temp.grant_valid('grant-one'), 'the first authorization code binds its provider grant');
select extensions.ok((select expires_at > now() + interval '29 days' from private.agent_connections
  where id = 'b1300000-0000-0000-0000-000000000001'), 'redeeming the code starts the full connection lifetime');
select extensions.ok(pg_temp.grant_valid('grant-one'), 'refresh keeps access for the same grant');
select extensions.ok(not pg_temp.grant_valid('grant-two'), 'a connection cannot be rebound to another provider grant');
select extensions.is(public.list_agent_oauth_connections('b1100000-0000-0000-0000-000000000001')->0->>'name',
  'Codex', 'owner sees the client name');
select extensions.is(jsonb_array_length(public.list_agent_oauth_connections('b1100000-0000-0000-0000-000000000002')),
  0, 'another account cannot list the connection');
select extensions.is(pg_temp.widgets()->'items'->0->>'canDraft', 'false', 'MCP tools enforce the read-only choice');
update private.agent_connections set expires_at = now() - interval '1 second'
where id = 'b1300000-0000-0000-0000-000000000001';
select extensions.ok(not pg_temp.grant_valid('grant-one'), 'an expired connection cannot refresh');
select extensions.is(pg_temp.widgets()->>'code', 'unauthorized', 'an expired connection cannot read widgets');
update private.agent_connections set expires_at = now() + interval '1 day'
where id = 'b1300000-0000-0000-0000-000000000001';
select extensions.is(public.revoke_agent_oauth_connection('b1100000-0000-0000-0000-000000000002',
  'b1300000-0000-0000-0000-000000000001'), null, 'non-owner cannot revoke');
select extensions.is(public.revoke_agent_oauth_connection('b1100000-0000-0000-0000-000000000001',
  'b1300000-0000-0000-0000-000000000001'), 'grant-one', 'owner can revoke the matching provider grant');
select extensions.ok(not pg_temp.grant_valid('grant-one'), 'revoked access cannot refresh');
select extensions.is(pg_temp.widgets()->>'code', 'unauthorized', 'revocation stops data calls immediately');

select * from extensions.finish();
rollback;
