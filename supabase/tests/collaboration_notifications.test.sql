begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(20);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
  ('fa000000-0000-0000-0000-000000000001', 'collaboration-owner@example.test', '{}', '{}'),
  ('fa000000-0000-0000-0000-000000000002', 'collaboration-invitee@example.test', '{}', '{}'),
  ('fa000000-0000-0000-0000-000000000003', 'collaboration-recipient@example.test', '{}', '{}');

insert into public.widgets (id, owner_id, name) values (
  'fa000000-0000-0000-0000-000000000011',
  'fa000000-0000-0000-0000-000000000001',
  'Collaboration fixture'
);

-- Fail an actual reservation after mutation, rather than bypassing existing RPC
-- checks with an invalid command. The constraint is rolled back with the test.
alter table public.notifications add constraint reject_collaboration_fixture_mail
  check (payload #>> '{email,subject}' <> 'Reject collaboration fixture mail') not valid;

create function pg_temp.collaboration_notice(
  recipient text, kind text, subject text default 'Collaboration fixture mail'
)
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'userId', u.id, 'recipientEmail', u.email, 'channel', 'email', 'kind', kind,
    'payload', jsonb_build_object('email', jsonb_build_object(
      'to', u.email, 'subject', subject, 'html', '<p>Collaboration</p>', 'text', 'Collaboration'
    ))
  )
  from public.users u where u.email = recipient;
$$;

create function pg_temp.collaboration_snapshot(recipient text)
returns jsonb language sql stable as $$
  select jsonb_build_object('id', c.id, 'role', c.role, 'accepted', c.accepted)
  from public.widget_collaborators c join public.users u on u.id = c.user_id
  where c.widget_id = 'fa000000-0000-0000-0000-000000000011' and u.email = recipient;
$$;

create function pg_temp.collaboration_change(
  action text, recipient text, next_role public.widget_role default null,
  emails jsonb default '[]', previous jsonb default null
)
returns setof public.notifications language sql as $$
  select result.*
  from public.users u
  cross join lateral public.mutate_widget_collaboration(
    'fa000000-0000-0000-0000-000000000011',
    case when action = 'accept' then u.id else 'fa000000-0000-0000-0000-000000000001' end,
    'fa000000-0000-0000-0000-000000000001',
    u.id, action, next_role,
    case when action not in ('invite', 'transfer')
      then coalesce(previous, pg_temp.collaboration_snapshot(recipient)) end,
    action = 'transfer', emails
  ) result
  where u.email = recipient;
$$;

select extensions.ok(
  has_function_privilege('service_role', 'public.mutate_widget_collaboration(uuid,uuid,uuid,uuid,text,public.widget_role,jsonb,boolean,jsonb)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.mutate_widget_collaboration(uuid,uuid,uuid,uuid,text,public.widget_role,jsonb,boolean,jsonb)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.mutate_widget_collaboration(uuid,uuid,uuid,uuid,text,public.widget_role,jsonb,boolean,jsonb)', 'EXECUTE'),
  'only the service role can execute collaboration through the Data API'
);

set local role service_role;

select extensions.throws_ok($test$
  select * from pg_temp.collaboration_change('invite', 'collaboration-invitee@example.test', 'viewer',
    jsonb_build_array(pg_temp.collaboration_notice(
      'collaboration-invitee@example.test', 'collaboration.invite_sent', 'Reject collaboration fixture mail'
    )));
$test$, '23514', null, 'a notification insert failure rejects the invitation');

select extensions.ok(
  pg_temp.collaboration_snapshot('collaboration-invitee@example.test') is null
  and not exists (select 1 from public.audit_logs where widget_id = 'fa000000-0000-0000-0000-000000000011')
  and not exists (select 1 from public.notifications where recipient_email = 'collaboration-invitee@example.test'),
  'a failed reservation leaves no invitation, audit entry, or notification'
);

select extensions.is(
  (select count(*) from pg_temp.collaboration_change('invite', 'collaboration-invitee@example.test', 'viewer',
    jsonb_build_array(pg_temp.collaboration_notice('collaboration-invitee@example.test', 'collaboration.invite_sent'))
  ) where kind = 'collaboration.invite_sent' and status = 'pending'
      and recipient_email = 'collaboration-invitee@example.test' and delivery_attempts = 1 and next_attempt_at > now()),
  1::bigint, 'an invitation returns a leased first attempt for the invitee'
);

select extensions.ok(
  pg_temp.collaboration_snapshot('collaboration-invitee@example.test') @> '{"role":"viewer","accepted":false}'
  and exists (select 1 from public.audit_logs
              where widget_id = 'fa000000-0000-0000-0000-000000000011' and action = 'widget.shared'),
  'the invitation and its audit entry commit with the delivery reservation'
);

select extensions.is(
  (select count(*) from pg_temp.collaboration_change('role', 'collaboration-invitee@example.test', 'editor')),
  0::bigint, 'changing a pending role does not reserve a notice'
);

select extensions.ok(
  pg_temp.collaboration_snapshot('collaboration-invitee@example.test') @> '{"role":"editor","accepted":false}'
  and (select count(*) from public.audit_logs
       where widget_id = 'fa000000-0000-0000-0000-000000000011' and action = 'role.changed') = 1,
  'the pending role change still updates and audits the membership'
);

select extensions.throws_ok($test$
  select * from pg_temp.collaboration_change(
    'remove', 'collaboration-invitee@example.test', previous =>
      pg_temp.collaboration_snapshot('collaboration-invitee@example.test') || '{"role":"viewer"}'
  );
$test$, 'PT409', 'collaboration_state_changed', 'a stale snapshot cannot change or notify about membership');

select extensions.is(
  (select count(*) from pg_temp.collaboration_change('accept', 'collaboration-invitee@example.test', emails =>
    jsonb_build_array(pg_temp.collaboration_notice('collaboration-owner@example.test', 'collaboration.invite_accepted'))
  ) where recipient_email = 'collaboration-owner@example.test' and kind = 'collaboration.invite_accepted'),
  1::bigint, 'accepting the invitation reserves one notice for the owner'
);

select extensions.is(
  (select count(*) from pg_temp.collaboration_change('accept', 'collaboration-invitee@example.test', emails =>
    jsonb_build_array(pg_temp.collaboration_notice('collaboration-owner@example.test', 'collaboration.invite_accepted')),
    previous => pg_temp.collaboration_snapshot('collaboration-invitee@example.test') || '{"accepted":false}'
  )), 0::bigint, 'replaying a successful acceptance reserves no additional notice'
);

select extensions.ok(
  pg_temp.collaboration_snapshot('collaboration-invitee@example.test') @> '{"accepted":true}'
  and (select count(*) from public.audit_logs
       where widget_id = 'fa000000-0000-0000-0000-000000000011' and action = 'collaborator.added') = 1
  and (select count(*) from public.notifications where recipient_email = 'collaboration-owner@example.test') = 1,
  'replayed acceptance leaves one audit entry and one notification'
);

select extensions.is(
  (select count(*) from pg_temp.collaboration_change('role', 'collaboration-invitee@example.test', 'viewer',
    jsonb_build_array(pg_temp.collaboration_notice('collaboration-invitee@example.test', 'collaboration.role_changed'))
  ) where recipient_email = 'collaboration-invitee@example.test' and kind = 'collaboration.role_changed'),
  1::bigint, 'changing an active role reserves an email for the member'
);

select extensions.is(
  (select count(*) from pg_temp.collaboration_change('role', 'collaboration-invitee@example.test', 'viewer',
    jsonb_build_array(pg_temp.collaboration_notice('collaboration-invitee@example.test', 'collaboration.role_changed')),
    pg_temp.collaboration_snapshot('collaboration-invitee@example.test') || '{"role":"editor"}'
  )), 0::bigint, 'replaying a successful role change reserves no additional notice'
);

select extensions.is(
  (select count(*) from pg_temp.collaboration_change('remove', 'collaboration-invitee@example.test', emails =>
    jsonb_build_array(pg_temp.collaboration_notice('collaboration-invitee@example.test', 'collaboration.collaborator_removed'))
  ) where recipient_email = 'collaboration-invitee@example.test' and kind = 'collaboration.collaborator_removed'),
  1::bigint, 'removing an active member reserves their removal email'
);

insert into public.widget_collaborators (widget_id, user_id, role, accepted) values (
  'fa000000-0000-0000-0000-000000000011', 'fa000000-0000-0000-0000-000000000003', 'viewer', false
);

select extensions.is(
  (select count(*) from pg_temp.collaboration_change('remove', 'collaboration-recipient@example.test')),
  0::bigint, 'removing a pending invite leaves no removal email'
);

select extensions.ok(
  pg_temp.collaboration_snapshot('collaboration-recipient@example.test') is null
  and pg_temp.collaboration_snapshot('collaboration-invitee@example.test') is null
  and (select count(*) from public.audit_logs
       where widget_id = 'fa000000-0000-0000-0000-000000000011' and action = 'collaborator.removed') = 2,
  'both removals still delete and audit their memberships'
);

insert into public.widget_collaborators (widget_id, user_id, role, accepted, accepted_at) values (
  'fa000000-0000-0000-0000-000000000011', 'fa000000-0000-0000-0000-000000000003', 'viewer', true, now()
);

select extensions.throws_ok($test$
  select * from pg_temp.collaboration_change('transfer', 'collaboration-recipient@example.test', emails =>
    jsonb_build_array(
      pg_temp.collaboration_notice('collaboration-recipient@example.test', 'collaboration.ownership_transferred'),
      pg_temp.collaboration_notice('collaboration-owner@example.test', 'collaboration.ownership_transferred', 'Reject collaboration fixture mail')
    )
  );
$test$, '23514', null, 'the second failed transfer reservation rejects the entire transfer');

select extensions.ok(
  (select owner_id = 'fa000000-0000-0000-0000-000000000001' from public.widgets where id = 'fa000000-0000-0000-0000-000000000011')
  and pg_temp.collaboration_snapshot('collaboration-owner@example.test') is null
  and pg_temp.collaboration_snapshot('collaboration-recipient@example.test') @> '{"role":"viewer","accepted":true}'
  and not exists (select 1 from public.audit_logs
                  where widget_id = 'fa000000-0000-0000-0000-000000000011' and action = 'ownership.transferred')
  and not exists (select 1 from public.notifications where kind = 'collaboration.ownership_transferred'
                  and recipient_email in ('collaboration-recipient@example.test', 'collaboration-owner@example.test')),
  'a failed transfer reservation rolls back ownership, memberships, audit, and the first email'
);

select extensions.is(
  (select array_agg(recipient_email order by recipient_email) from pg_temp.collaboration_change(
    'transfer', 'collaboration-recipient@example.test', emails => jsonb_build_array(
      pg_temp.collaboration_notice('collaboration-recipient@example.test', 'collaboration.ownership_transferred'),
      pg_temp.collaboration_notice('collaboration-owner@example.test', 'collaboration.ownership_transferred')
    )
  ) where kind = 'collaboration.ownership_transferred' and delivery_attempts = 1),
  array['collaboration-owner@example.test', 'collaboration-recipient@example.test'],
  'transfer leases one email for each party'
);

select extensions.ok(
  (select owner_id = 'fa000000-0000-0000-0000-000000000003' from public.widgets where id = 'fa000000-0000-0000-0000-000000000011')
  and pg_temp.collaboration_snapshot('collaboration-owner@example.test') @> '{"role":"editor","accepted":true}'
  and pg_temp.collaboration_snapshot('collaboration-recipient@example.test') is null
  and (select count(*) from public.audit_logs
       where widget_id = 'fa000000-0000-0000-0000-000000000011' and action = 'ownership.transferred') = 1,
  'a successful transfer preserves membership reconciliation and its immutable audit entry'
);

reset role;
select * from extensions.finish();
rollback;
