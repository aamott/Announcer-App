begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(5);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
values ('f5100000-0000-0000-0000-000000000001', 'feed-owner@example.test', '{}', '{}');
update public.subscriptions set tier = 'standard'
where user_id = 'f5100000-0000-0000-0000-000000000001';

insert into public.widgets (id, owner_id, type, name) values
  ('f5200000-0000-0000-0000-000000000001', 'f5100000-0000-0000-0000-000000000001', 'blog', 'Blog'),
  ('f5200000-0000-0000-0000-000000000002', 'f5100000-0000-0000-0000-000000000001', 'faq', 'FAQ'),
  ('f5200000-0000-0000-0000-000000000003', 'f5100000-0000-0000-0000-000000000001', 'announcement', 'Announcement');

set local role authenticated;
set local request.jwt.claim.sub = 'f5100000-0000-0000-0000-000000000001';

select extensions.lives_ok($$
  insert into public.announcements (widget_id, title, content, published)
  values ('f5200000-0000-0000-0000-000000000001', 'Post title', 'Post body', false)
$$, 'owners can save a Blog draft');

select extensions.lives_ok($$
  insert into public.announcements (widget_id, title, content)
  values ('f5200000-0000-0000-0000-000000000002', 'Question', 'Answer')
$$, 'owners can create an FAQ entry');

select extensions.throws_ok($$
  update public.announcements set content = repeat('é', 4100)
  where widget_id = 'f5200000-0000-0000-0000-000000000001'
$$, '23514', 'Shorten the title or body so the full text fits in the widget.',
   'Blog updates enforce the encoded public text limit');

select extensions.throws_ok($$
  insert into public.announcements (widget_id, title, content)
  values ('f5200000-0000-0000-0000-000000000002', 'Long answer', repeat('"', 4100))
$$, '23514', 'Shorten the title or body so the full text fits in the widget.',
   'FAQ inserts include escaped quotes in the text budget');

select extensions.lives_ok($$
  insert into public.announcements (widget_id, title, content)
  values ('f5200000-0000-0000-0000-000000000003', 'Long announcement', repeat('é', 4100))
$$, 'announcements still save full text for the clipped public projection');

reset role;
select * from extensions.finish();
rollback;
