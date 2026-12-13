alter table public.notifications
  add column delivery_attempts smallint not null default 0,
  add column next_attempt_at timestamptz;

create index notifications_idempotency_window_idx
  on public.notifications ((payload ->> 'idempotencyKey'), created_at desc)
  where channel = 'email' and (payload ->> 'idempotencyKey') is not null;

create index notifications_next_attempt_idx
  on public.notifications (next_attempt_at, id)
  where channel = 'email' and next_attempt_at is not null;

-- The transaction lock covers only the lookup and insert. Delivery happens
-- after commit. A rolling cutoff preserves repeat transitions after one hour.
create function public.create_email_notification(
  p_user_id uuid, p_recipient_email text, p_kind text, p_payload jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  notification_key text := p_payload ->> 'idempotencyKey';
  notification public.notifications;
  cutoff timestamptz;
begin
  if notification_key is not null then
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(notification_key, 596013)
    );
    cutoff := clock_timestamp() - interval '1 hour';
    select n.* into notification
    from public.notifications n
    where n.channel = 'email'
      and (n.payload ->> 'idempotencyKey') = notification_key
      and n.created_at >= cutoff
    order by n.created_at desc
    limit 1;

    if found then
      return jsonb_build_object('record', to_jsonb(notification), 'created', false);
    end if;
  end if;

  insert into public.notifications (
    user_id, recipient_email, channel, kind, payload, delivery_attempts, next_attempt_at
  ) values (
    p_user_id, p_recipient_email, 'email', p_kind, p_payload, 1, now() + interval '20 minutes'
  ) returning * into notification;
  return jsonb_build_object('record', to_jsonb(notification), 'created', true);
end;
$$;

-- Claim a small batch for the scheduled worker, or one row for a direct retry.
-- Advancing the next time before delivery also recovers a crashed invocation.
create function public.claim_email_retries(p_notification_id uuid default null)
returns setof public.notifications
language sql
security invoker
set search_path = ''
as $$
  with due as (
    select n.id
    from public.notifications n
    where n.channel = 'email'
      and n.status in ('pending', 'failed')
      and n.delivery_attempts < 4
      and (
        (p_notification_id is null and n.next_attempt_at <= now())
        or (n.id = p_notification_id and (
          n.next_attempt_at <= now() or n.status = 'failed' or n.delivery_attempts = 0
        ))
      )
    order by n.next_attempt_at, n.id
    limit 2
    for update skip locked
  )
  update public.notifications n
  set status = 'pending',
      delivery_attempts = n.delivery_attempts + 1,
      next_attempt_at = now() + case n.delivery_attempts
        when 0 then interval '20 minutes'
        when 1 then interval '4 hours'
        when 2 then interval '24 hours'
      end
  from due
  where n.id = due.id
  returning n.*;
$$;

revoke all on function public.create_email_notification(uuid, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_email_notification(uuid, text, text, jsonb)
  to service_role;
revoke all on function public.claim_email_retries(uuid) from public, anon, authenticated;
grant execute on function public.claim_email_retries(uuid) to service_role;
