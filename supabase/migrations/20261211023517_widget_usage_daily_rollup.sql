begin;

-- Keep the backfill and trigger install in one transaction. Abort
-- quickly if another transaction prevents the required write lock.
set local lock_timeout = '5s';

create table private.widget_usage_daily (
  widget_id uuid not null references public.widgets (id) on delete cascade,
  usage_date date not null,
  view_count bigint not null,
  primary key (widget_id, usage_date)
);

alter table private.widget_usage_daily enable row level security;
revoke all on table private.widget_usage_daily from public, anon, authenticated;
grant select on table private.widget_usage_daily to service_role;

-- Raw events remain the source. The trigger runs within the same transaction
-- and only that trigger maintains the derived table.
create function private.update_widget_usage_daily()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' then
    -- Subtract with UPDATE so a widget cascade cannot recreate a deleted bucket.
    update private.widget_usage_daily
    set view_count = view_count - old.view_count
    where widget_id = old.widget_id
      and usage_date = (old.occurred_at at time zone 'UTC')::date;
  end if;

  if tg_op <> 'DELETE' then
    insert into private.widget_usage_daily as daily (widget_id, usage_date, view_count)
    values (new.widget_id, (new.occurred_at at time zone 'UTC')::date, new.view_count)
    on conflict (widget_id, usage_date)
    do update set view_count = daily.view_count + excluded.view_count;
  end if;

  return null; -- AFTER trigger
end;
$$;
revoke all on function private.update_widget_usage_daily()
  from public, anon, authenticated, service_role;

lock table public.usage_events in share row exclusive mode;

insert into private.widget_usage_daily (widget_id, usage_date, view_count)
select widget_id, (occurred_at at time zone 'UTC')::date, sum(view_count)
from public.usage_events
group by widget_id, (occurred_at at time zone 'UTC')::date;

create trigger maintain_widget_usage_daily
after insert or delete or update of widget_id, occurred_at, view_count on public.usage_events
for each row execute function private.update_widget_usage_daily();

create function public.sum_owner_widget_views_since(p_owner_id uuid, p_since timestamptz)
returns bigint
language sql
stable
strict
security invoker
set search_path = ''
as $$
  with owned as (
    select id from public.widgets where owner_id = p_owner_id
  ), boundary as (
    -- Midnight starts use daily totals immediately. Otherwise count the first
    -- partial day from raw events, ending at the next UTC midnight.
    select (
      (p_since at time zone 'UTC')::date
      + case when (p_since at time zone 'UTC')::time = time '00:00:00' then 0 else 1 end
    ) as first_full_day
  )
  select (
    coalesce((
      select sum(daily.view_count)
      from owned
      join private.widget_usage_daily as daily on daily.widget_id = owned.id
      where daily.usage_date >= boundary.first_full_day
    ), 0)
    + coalesce((
      select sum(events.view_count)
      from owned
      join public.usage_events as events on events.widget_id = owned.id
      where events.occurred_at >= p_since
        and events.occurred_at < boundary.first_full_day::timestamp at time zone 'UTC'
    ), 0)
  )::bigint
  from boundary;
$$;
revoke all on function public.sum_owner_widget_views_since(uuid, timestamptz)
  from public, anon, authenticated;
grant execute on function public.sum_owner_widget_views_since(uuid, timestamptz)
  to service_role;

notify pgrst, 'reload schema';

commit;
