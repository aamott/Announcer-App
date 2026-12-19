begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(3);

insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
values ('f6400000-0000-0000-0000-000000000001', 'stripe-mirror@example.test', '{}', '{}');

set local role service_role;
select extensions.is(
  (select mirror_revision from public.subscriptions where user_id = 'f6400000-0000-0000-0000-000000000001'),
  0::bigint, 'new subscriptions start at revision zero'
);
select extensions.results_eq(
  $$update public.subscriptions set spending_cap_cents = 1000
    where user_id = 'f6400000-0000-0000-0000-000000000001' returning mirror_revision$$,
  $$values (1::bigint)$$,
  'every update advances the revision, including local billing settings'
);
select extensions.is_empty(
  $$update public.subscriptions set status = 'past_due'
    where user_id = 'f6400000-0000-0000-0000-000000000001' and mirror_revision = 0 returning mirror_revision$$,
  'a write based on an old revision leaves the mirror unchanged'
);

reset role;
select * from extensions.finish();
rollback;
