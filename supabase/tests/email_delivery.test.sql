begin;

create extension if not exists pgtap with schema extensions;
select extensions.plan(16);

select extensions.ok(
  not has_function_privilege('anon', 'public.create_email_notification(uuid,text,text,jsonb)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.create_email_notification(uuid,text,text,jsonb)', 'EXECUTE'),
  'browser roles cannot reserve email delivery'
);
select extensions.ok(
  not has_function_privilege('anon', 'public.claim_email_retries(uuid)', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.claim_email_retries(uuid)', 'EXECUTE'),
  'browser roles cannot claim retries'
);
select extensions.ok(
  has_function_privilege('service_role', 'public.create_email_notification(uuid,text,text,jsonb)', 'EXECUTE')
  and has_function_privilege('service_role', 'public.claim_email_retries(uuid)', 'EXECUTE'),
  'service role can reserve and claim delivery'
);

set local role service_role;
select extensions.is(
  public.create_email_notification(null, 'fixture@example.test', 'test', '{"idempotencyKey":"email-test"}') ->> 'created',
  'true', 'the first transition reserves a delivery'
);
select extensions.is(
  public.create_email_notification(null, 'fixture@example.test', 'test', '{"idempotencyKey":"email-test"}') ->> 'created',
  'false', 'a repeated transition reuses the reservation'
);
select extensions.is(
  (select count(*) from public.notifications where payload ->> 'idempotencyKey' = 'email-test'),
  1::bigint, 'only one row exists for the transition'
);
select extensions.is(
  (select count(*) from public.claim_email_retries()), 0::bigint,
  'the reservation protects the immediate send from a concurrent scheduler'
);

update public.notifications
set created_at = now() - interval '1 hour 1 second', next_attempt_at = null
where payload ->> 'idempotencyKey' = 'email-test';

select extensions.is(
  public.create_email_notification(null, 'fixture@example.test', 'test', '{"idempotencyKey":"email-test"}') ->> 'created',
  'true', 'repeat transitions outside the one-hour window get a separate row'
);

update public.notifications
set next_attempt_at = now() - interval '1 minute'
where payload ->> 'idempotencyKey' = 'email-test' and next_attempt_at is not null;

select extensions.is(
  (select delivery_attempts from public.claim_email_retries()), 2::smallint,
  'the due attempt is claimed and advances the delivery count'
);
select extensions.is(
  (select count(*) from public.claim_email_retries()), 0::bigint,
  'a claimed attempt is not immediately eligible again'
);

update public.notifications
set next_attempt_at = now() - interval '1 minute'
where payload ->> 'idempotencyKey' = 'email-test' and delivery_attempts = 2;
select extensions.is(
  (select next_attempt_at from public.claim_email_retries()), now() + interval '24 hours',
  'another retry is reserved beyond the provider deduplication window'
);

update public.notifications
set next_attempt_at = now() - interval '1 minute'
where payload ->> 'idempotencyKey' = 'email-test' and delivery_attempts = 3;
select extensions.is(
  (select delivery_attempts from public.claim_email_retries()), 4::smallint,
  'the final uncertain attempt remains eligible'
);
select extensions.is(
  (select count(*) from public.claim_email_retries()), 0::bigint,
  'the last allowed retry clears the schedule'
);

insert into public.notifications (recipient_email, channel, kind, status, next_attempt_at)
values ('fixture@example.test', 'email', 'test', 'sent', now() - interval '1 minute'),
       ('fixture@example.test', 'email', 'test', 'failed', null);

select extensions.is(
  (select count(*) from public.claim_email_retries()), 0::bigint,
  'automatic retries exclude sent notifications and legacy rows'
);
select extensions.is(
  (select delivery_attempts from public.claim_email_retries(
    (select id from public.notifications where kind = 'test' and status = 'failed')
  )), 1::smallint, 'an explicitly requested legacy notification can still be retried'
);

insert into public.notifications (recipient_email, channel, kind, next_attempt_at)
select 'fixture@example.test', 'email', 'test', now() - interval '1 minute'
from generate_series(1, 3);
select extensions.is(
  (select count(*) from public.claim_email_retries()), 2::bigint,
  'a scheduled invocation claims a bounded batch'
);

reset role;
select * from extensions.finish();
rollback;
