begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(4);

insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('f6300000-0000-0000-0000-000000000001', 'invite-owner@example.test', now(), '{}', '{}'),
  ('f6300000-0000-0000-0000-000000000002', 'invite-member@example.test', now(), '{}', '{}');
insert into public.widgets (id, owner_id, name) values
  ('f6300000-0000-0000-0000-000000000003', 'f6300000-0000-0000-0000-000000000001', 'Invitation');
insert into public.widget_invitations (
  id, widget_id, email, role, status, token, inviter_email, expires_at, accepted_at, accepted_by
) values (
  'f6300000-0000-0000-0000-000000000004', 'f6300000-0000-0000-0000-000000000003',
  'invite-member@example.test', 'viewer', 'accepted', repeat('x', 43), 'invite-owner@example.test',
  now() + interval '1 day', now(), 'f6300000-0000-0000-0000-000000000002'
);
insert into public.widget_collaborators (widget_id, user_id, role, accepted) values
  ('f6300000-0000-0000-0000-000000000003', 'f6300000-0000-0000-0000-000000000002', 'viewer', true);

create function pg_temp.retry_invitation(token text) returns bigint language sql as $$
  select count(*) from public.respond_to_widget_invitation(
    'f6300000-0000-0000-0000-000000000004', token, 'f6300000-0000-0000-0000-000000000002',
    true, 'f6300000-0000-0000-0000-000000000001', 'viewer', null
  );
$$;

set local role service_role;
select extensions.is(pg_temp.retry_invitation(repeat('x', 43)), 0::bigint,
  'an accepted member can retry without generating a notification');

delete from public.widget_collaborators where widget_id = 'f6300000-0000-0000-0000-000000000003';
select extensions.throws_ok($$select pg_temp.retry_invitation(repeat('x', 43))$$,
  'PT404', 'invitation_not_available', 'an old invitation link is unavailable after removal');
select extensions.throws_ok($$select pg_temp.retry_invitation(null)$$,
  'PT404', 'invitation_not_available', 'the legacy email path also rejects removed members');

update public.widgets set owner_id = 'f6300000-0000-0000-0000-000000000002'
where id = 'f6300000-0000-0000-0000-000000000003';
select extensions.is(pg_temp.retry_invitation(repeat('x', 43)), 0::bigint,
  'the invitee can retry after becoming the owner');

reset role;
select * from extensions.finish();
rollback;
