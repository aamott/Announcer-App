begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(4);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
values ('f6500000-0000-0000-0000-000000000001', 'entry-version@example.test', '{}', '{}');
insert into public.widgets (id, owner_id, name)
values ('f6500000-0000-0000-0000-000000000002', 'f6500000-0000-0000-0000-000000000001', 'Revision test');
insert into public.announcements (id, widget_id, title, content, agent_revision)
values ('f6500000-0000-0000-0000-000000000003', 'f6500000-0000-0000-0000-000000000002', 'Old entry', 'Body', null);

set local role authenticated;
set local request.jwt.claim.sub = 'f6500000-0000-0000-0000-000000000001';

with edited as (
  update public.announcements set published = false
  where id = 'f6500000-0000-0000-0000-000000000003' and agent_revision is null
  returning agent_revision
)
select extensions.isnt(
  (select agent_revision from edited),
  null::uuid, 'a legacy entry acquires its revision when an owner edits it'
);
select extensions.is_empty(
  $$update public.announcements set published = true
    where id = 'f6500000-0000-0000-0000-000000000003' and agent_revision is null returning id$$,
  'an older editor cannot undo that publish state change'
);
with created as (
  insert into public.announcements (widget_id, title, content)
  values ('f6500000-0000-0000-0000-000000000002', 'New entry', 'Body') returning agent_revision
)
select extensions.isnt(
  (select agent_revision from created),
  null::uuid, 'a new browser-created entry receives a revision by default'
);
select extensions.ok(
  not has_column_privilege('authenticated', 'public.announcements', 'agent_revision', 'UPDATE'),
  'entry revisions remain database-managed'
);

reset role;
select * from extensions.finish();
rollback;
