begin;

-- A paid allowance uses raw events only for the partial opening day of its
-- current monthly period. Analytics continues to use retained daily totals.
create index usage_events_time_brin_idx on public.usage_events using brin (occurred_at);

create or replace function private.update_widget_usage_daily()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' and current_setting('announceit.archive_widget_usage', true) = 'on' then
    return null;
  end if;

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

create function public.prune_raw_widget_usage()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform set_config('announceit.archive_widget_usage', 'on', true);
  with batch as (
    select id from public.usage_events where occurred_at < now() - interval '45 days'
    limit 5000 for update skip locked
  )
  delete from public.usage_events e using batch where e.id = batch.id;
  get diagnostics v_count = row_count;
  perform set_config('announceit.archive_widget_usage', 'off', true);
  return v_count;
end;
$$;
revoke all on function public.prune_raw_widget_usage() from public, anon, authenticated;
grant execute on function public.prune_raw_widget_usage() to service_role;

notify pgrst, 'reload schema';
commit;
