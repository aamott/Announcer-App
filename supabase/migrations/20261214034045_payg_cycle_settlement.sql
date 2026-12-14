begin;

-- Old sandbox/prototype opt-ins predate tier-specific prices and consent.
alter table public.subscriptions add column payg_consented_at timestamptz;
update public.subscriptions set payg_enabled = false where payg_enabled;
alter table public.subscriptions add constraint payg_requires_consent_and_cap check (
  not payg_enabled or (payg_consented_at is not null and spending_cap_cents is not null)
);

create table private.payg_cycles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  subscription_id text not null,
  customer_id text not null,
  period_start timestamptz not null,
  period_end timestamptz not null,
  tier public.subscription_tier not null check (tier in ('standard', 'premium')),
  rate_cents integer not null,
  base_cents integer not null,
  cap_cents integer not null check (cap_cents > base_cents),
  accepting_views boolean not null,
  view_count bigint not null default 0,
  billed_cents integer not null default 0,
  renewal_invoice_id text unique,
  operation_id uuid,
  operation_at timestamptz,
  operation_cents integer,
  operation_invoice_id text,
  next_attempt_at timestamptz not null default now(),
  notified_percent integer not null default 0,
  unique (subscription_id, period_start)
);
alter table private.payg_cycles enable row level security;
create index payg_cycles_renewal_idx on private.payg_cycles (subscription_id, period_end);
create index payg_cycles_due_idx on private.payg_cycles (next_attempt_at)
  where renewal_invoice_id is null;
revoke all on private.payg_cycles from public, anon, authenticated, service_role;

create function private.payg_accrued(c private.payg_cycles)
returns integer
language sql
immutable
set search_path = ''
as $$
  select least(
    c.cap_cents - c.base_cents,
    (c.view_count * c.rate_cents + 500) / 1000
  )::integer;
$$;

-- Apply opt-in, cap changes, and Stripe period changes over the same cycle row
-- that the metering trigger updates. Freeze its agreed rate for that period.
create function private.sync_payg_cycle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cycle private.payg_cycles;
  v_accepting boolean := new.payg_enabled and new.status = 'active';
  v_base integer;
begin
  if tg_op = 'UPDATE' then
    update private.payg_cycles set accepting_views = false
    where subscription_id = old.stripe_subscription_id and period_start = old.current_period_start
      and accepting_views and (
        not v_accepting or new.stripe_subscription_id is distinct from old.stripe_subscription_id
        or new.current_period_start <> old.current_period_start
        or new.tier <> old.tier
      );
  end if;

  if new.stripe_subscription_id is null or new.stripe_customer_id is null then return null; end if;

  select * into v_cycle from private.payg_cycles
  where subscription_id = new.stripe_subscription_id and period_start = new.current_period_start
  for update;

  if found then
    if new.spending_cap_cents is not null and new.spending_cap_cents < v_cycle.base_cents + private.payg_accrued(v_cycle)
      and (v_accepting or private.payg_accrued(v_cycle) > 0)
    then
      raise exception 'payg_cap_below_accrued';
    end if;
    if v_accepting and (v_cycle.tier <> new.tier or new.spending_cap_cents <= v_cycle.base_cents) then
      raise exception 'payg_cycle_terms_changed';
    end if;
    update private.payg_cycles set
      accepting_views = v_accepting and renewal_invoice_id is null,
      cap_cents = case when new.spending_cap_cents > base_cents
        then new.spending_cap_cents else cap_cents end
    where id = v_cycle.id;
  elsif v_accepting then
    -- The launch terms are mirrored in packages/types/src/tiers.ts.
    v_base := case new.tier when 'standard' then 1000 when 'premium' then 2000 end;
    if v_base is null or new.spending_cap_cents <= v_base then
      raise exception 'payg_cap_below_accrued';
    end if;
    insert into private.payg_cycles (
      user_id, subscription_id, customer_id, period_start, period_end, tier,
      rate_cents, base_cents, cap_cents, accepting_views
    ) values (
      new.user_id, new.stripe_subscription_id, new.stripe_customer_id,
      new.current_period_start, new.current_period_end, new.tier,
      case new.tier when 'standard' then 75 else 50 end, v_base, new.spending_cap_cents, true
    );
  end if;
  return null;
end;
$$;

create trigger sync_payg_cycle after insert or update of payg_enabled, payg_consented_at,
  spending_cap_cents, status, tier, stripe_subscription_id, current_period_start, current_period_end
on public.subscriptions for each row execute function private.sync_payg_cycle();

alter table public.usage_events add column payg_cycle_id uuid;

-- The runtime supplies a period only for fraud-screened, authorized overage.
-- Billable views during outage fallback and traffic concurrent with the cap
-- can be served for free. The charge never grows past the confirmed cap.
create function private.meter_payg_view()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.payg_cycles c
  set view_count = least(
    c.view_count + new.view_count,
    ((c.cap_cents - c.base_cents)::bigint * 1000 + 499) / c.rate_cents
  )
  where c.user_id = new.billing_owner_id and c.id = new.payg_cycle_id
    and c.accepting_views and new.occurred_at >= c.period_start and new.occurred_at < c.period_end
    and c.view_count * c.rate_cents + 500 < (c.cap_cents - c.base_cents)::bigint * 1000;
  return null;
end;
$$;
create trigger meter_payg_view after insert on public.usage_events
  for each row when (new.payg_cycle_id is not null and new.view_count > 0)
  execute function private.meter_payg_view();

create function public.get_payg_usage(
  p_owner_id uuid, p_period_start timestamptz, p_subscription_id text
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'views', public.sum_owner_widget_views_since(p_owner_id, p_period_start),
    'cycleId', c.id,
    'cents', coalesce(private.payg_accrued(c), 0),
    'acceptingViews', coalesce(c.accepting_views, false)
  )
  from (select p_owner_id as owner) owner
  left join private.payg_cycles c on c.user_id = owner.owner
    and c.subscription_id = p_subscription_id and c.period_start = p_period_start;
$$;

-- Select at most one job per call. Reservations use a stable operation key,
-- even after a stale lease or after the previous Worker lost Stripe's reply.
create function public.claim_payg_invoice(
  p_subscription_id text default null, p_period_end timestamptz default null,
  p_invoice_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cycle private.payg_cycles;
  v_due integer;
begin
  if p_invoice_id is not null then
    select * into v_cycle from private.payg_cycles
    where subscription_id = p_subscription_id and period_end = p_period_end
    order by period_start desc limit 1 for update;
    if not found or v_cycle.renewal_invoice_id = p_invoice_id then return null; end if;
    if v_cycle.renewal_invoice_id is not null
      or (v_cycle.operation_id is not null and v_cycle.operation_invoice_id is distinct from p_invoice_id)
      or v_cycle.operation_at < now() - interval '20 hours'
    then
      raise exception 'payg_invoice_conflict';
    end if;
  else
    select * into v_cycle from private.payg_cycles c
    where c.renewal_invoice_id is null and c.next_attempt_at <= now()
      and (c.operation_id is not null and c.operation_at >= now() - interval '20 hours'
        and c.operation_invoice_id is null
        or c.operation_id is null
          and private.payg_accrued(c) - c.billed_cents >= 500)
    order by c.next_attempt_at
    limit 1 for update skip locked;
    if not found then return null; end if;
  end if;

  v_due := coalesce(v_cycle.operation_cents, private.payg_accrued(v_cycle) - v_cycle.billed_cents);
  if v_due <= 0 then
    update private.payg_cycles set renewal_invoice_id = p_invoice_id, accepting_views = false
    where id = v_cycle.id;
    return null;
  end if;
  update private.payg_cycles set
    operation_id = coalesce(operation_id, gen_random_uuid()),
    operation_at = coalesce(operation_at, now()),
    operation_cents = v_due,
    operation_invoice_id = p_invoice_id,
    accepting_views = accepting_views and p_invoice_id is null,
    next_attempt_at = now() + interval '5 minutes'
  where id = v_cycle.id returning * into v_cycle;

  return jsonb_build_object(
    'cycleId', v_cycle.id, 'operationId', v_cycle.operation_id,
    'cents', v_due, 'customerId', v_cycle.customer_id, 'userId', v_cycle.user_id,
    'subscriptionId', v_cycle.subscription_id,
    'tier', v_cycle.tier, 'periodStart', v_cycle.period_start, 'periodEnd', v_cycle.period_end
  );
end;
$$;

create function public.finish_payg_invoice(p_id uuid, p_operation_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.payg_cycles set
    billed_cents = billed_cents + operation_cents,
    renewal_invoice_id = operation_invoice_id,
    operation_id = null,
    operation_at = null,
    operation_cents = null,
    operation_invoice_id = null,
    next_attempt_at = now()
  where id = p_id and operation_id = p_operation_id;
$$;

-- Reserve and send only the highest newly reached threshold. The durable
-- notification key is checked before dispatch to survive a lost acknowledgement.
create function public.list_payg_budget_notices()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with notices as (
    select c.id as "cycleId", c.user_id as "userId", u.email, c.cap_cents as "capCents",
      c.base_cents + private.payg_accrued(c) as "accruedCents",
      case when c.base_cents + private.payg_accrued(c) >= c.cap_cents then 100
        when (c.base_cents::bigint + private.payg_accrued(c)) * 100 >= c.cap_cents::bigint * 90 then 90
        when (c.base_cents::bigint + private.payg_accrued(c)) * 100 >= c.cap_cents::bigint * 80 then 80
        else 0 end as percent,
      c.notified_percent
    from private.payg_cycles c join public.users u on u.id = c.user_id
    where c.accepting_views and c.notified_percent < 100 and c.period_end > now() and u.email is not null
  )
  select coalesce(jsonb_agg(to_jsonb(due) - 'notified_percent'), '[]'::jsonb)
  from (select * from notices where percent > notified_percent order by "cycleId" limit 5) due;
$$;

create function public.finish_payg_budget_notice(p_id uuid, p_percent integer)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.payg_cycles set notified_percent = greatest(notified_percent, p_percent)
  where id = p_id and p_percent in (80, 90, 100);
$$;

revoke all on function private.payg_accrued(private.payg_cycles), private.sync_payg_cycle(),
  private.meter_payg_view() from public, anon, authenticated, service_role;
revoke all on function public.get_payg_usage(uuid, timestamptz, text),
  public.claim_payg_invoice(text, timestamptz, text), public.finish_payg_invoice(uuid, uuid),
  public.list_payg_budget_notices(), public.finish_payg_budget_notice(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.get_payg_usage(uuid, timestamptz, text),
  public.claim_payg_invoice(text, timestamptz, text), public.finish_payg_invoice(uuid, uuid),
  public.list_payg_budget_notices(), public.finish_payg_budget_notice(uuid, integer) to service_role;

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
    cutoff := case when p_kind in (
      'billing.payment_failure', 'billing.budget_warning_80', 'billing.budget_warning_90',
      'billing.budget_capped'
    ) then '-infinity'::timestamptz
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

notify pgrst, 'reload schema';
commit;
