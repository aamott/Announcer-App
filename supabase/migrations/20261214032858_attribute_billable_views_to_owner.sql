begin;
set local lock_timeout = '5s';

-- Legacy views followed the widget's current owner. Preserve that starting
-- balance at migration time, then keep each new view with its serving owner.
alter table public.usage_events add column billing_owner_id uuid;
update public.usage_events e set billing_owner_id = w.owner_id
from public.widgets w where w.id = e.widget_id;
alter table public.usage_events alter column billing_owner_id set not null;
create index usage_events_billing_owner_time_idx on public.usage_events (billing_owner_id, occurred_at);

alter table private.widget_usage_daily add column billing_owner_id uuid;
update private.widget_usage_daily d set billing_owner_id = w.owner_id
from public.widgets w where w.id = d.widget_id;
alter table private.widget_usage_daily
  drop constraint widget_usage_daily_pkey,
  add primary key (widget_id, usage_date, billing_owner_id);
create index widget_usage_daily_billing_owner_date_idx
  on private.widget_usage_daily (billing_owner_id, usage_date);

-- Older Workers and service fixtures can still insert usage during rollout.
create function private.fill_usage_billing_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.billing_owner_id is null then
    select w.owner_id into new.billing_owner_id from public.widgets w where w.id = new.widget_id;
  end if;
  return new;
end;
$$;
revoke all on function private.fill_usage_billing_owner() from public, anon, authenticated, service_role;
create trigger fill_usage_billing_owner before insert on public.usage_events
  for each row execute function private.fill_usage_billing_owner();

create or replace function private.update_widget_usage_daily()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' then
    update private.widget_usage_daily
    set view_count = view_count - old.view_count
    where widget_id = old.widget_id and billing_owner_id = old.billing_owner_id
      and usage_date = (old.occurred_at at time zone 'UTC')::date;
  end if;

  if tg_op <> 'DELETE' then
    insert into private.widget_usage_daily as daily (widget_id, usage_date, billing_owner_id, view_count)
    values (new.widget_id, (new.occurred_at at time zone 'UTC')::date, new.billing_owner_id, new.view_count)
    on conflict (widget_id, usage_date, billing_owner_id)
    do update set view_count = daily.view_count + excluded.view_count;
  end if;
  return null;
end;
$$;

drop trigger maintain_widget_usage_daily on public.usage_events;
create trigger maintain_widget_usage_daily
after insert or delete or update of widget_id, occurred_at, billing_owner_id, view_count on public.usage_events
for each row execute function private.update_widget_usage_daily();

create or replace function public.sum_owner_widget_views_since(p_owner_id uuid, p_since timestamptz)
returns bigint
language sql
stable
strict
security invoker
set search_path = ''
as $$
  with boundary as (
    select (p_since at time zone 'UTC')::date
      + case when (p_since at time zone 'UTC')::time = time '00:00:00' then 0 else 1 end
      as first_full_day
  )
  select (
    coalesce((select sum(d.view_count) from private.widget_usage_daily d
      where d.billing_owner_id = p_owner_id and d.usage_date >= first_full_day), 0)
    + coalesce((select sum(e.view_count) from public.usage_events e
      where e.billing_owner_id = p_owner_id and e.occurred_at >= p_since
        and e.occurred_at < first_full_day::timestamp at time zone 'UTC'), 0)
  )::bigint
  from boundary;
$$;

create or replace function public.list_widget_usage_days(
  p_widget_id uuid default null,
  p_since date default null,
  p_after_widget uuid default null,
  p_after_day date default null
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  -- Find candidates through the owner and collaborator indexes before reading
  -- usage. Daily-row RLS remains the authority on what's visible.
  with candidates as (
    select w.id from public.widgets w
    where w.owner_id = (select auth.uid()) and w.deleted_at is null
    union
    select c.widget_id from public.widget_collaborators c
    where c.user_id = (select auth.uid()) and c.accepted
    union
    select w.id from public.widgets w where (select private.is_admin(auth.uid()))
  ), page as (
    select d.widget_id, d.usage_date, sum(d.view_count)::bigint as view_count
    from candidates c
    join private.widget_usage_daily d on d.widget_id = c.id
    where d.view_count <> 0
      and (p_widget_id is null or d.widget_id = p_widget_id)
      and (p_since is null or d.usage_date >= p_since)
      and (p_after_widget is null or (d.widget_id, d.usage_date) > (p_after_widget, p_after_day))
    group by d.widget_id, d.usage_date
    order by d.widget_id, d.usage_date
    limit 500 -- Keep in sync with the api-client cursor loop.
  )
  -- One scalar result keeps PostgREST's relation row limit out of pagination.
  select coalesce(jsonb_agg(page order by page.widget_id, page.usage_date), '[]'::jsonb) from page;
$$;

notify pgrst, 'reload schema';
commit;
