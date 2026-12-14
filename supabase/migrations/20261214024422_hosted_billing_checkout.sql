-- The API compares this reservation's ID when advancing or reconciling Checkout.
-- Customer-readable subscription rows contain no Stripe-hosted redirect URLs.
alter table public.subscriptions add column stripe_checkout_attempt jsonb;

create unique index subscriptions_stripe_customer_id_idx
  on public.subscriptions (stripe_customer_id) where stripe_customer_id is not null;

-- A payment-failure email is reserved once per invoice, including webhook
-- replays beyond the generic email deduplication window.
create or replace function public.create_email_notification(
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
    cutoff := case p_kind when 'billing.payment_failure' then '-infinity'::timestamptz
      else clock_timestamp() - interval '1 hour' end;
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
