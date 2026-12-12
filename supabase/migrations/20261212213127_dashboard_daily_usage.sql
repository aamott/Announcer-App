begin;

-- Keep the rollup in the private schema and give dashboard reads the same
-- visibility as usage_events. The service role still owns billing reads.
create policy widget_usage_daily_select_member on private.widget_usage_daily
  for select to authenticated
  using (
    private.widget_role_of(widget_id, (select auth.uid())) is not null
    or (select private.is_admin(auth.uid()))
  );
grant select on table private.widget_usage_daily to authenticated;

create function public.list_widget_usage_days(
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
    select d.widget_id, d.usage_date, d.view_count
    from candidates c
    join private.widget_usage_daily d on d.widget_id = c.id
    where d.view_count <> 0
      and (p_widget_id is null or d.widget_id = p_widget_id)
      and (p_since is null or d.usage_date >= p_since)
      and (p_after_widget is null or (d.widget_id, d.usage_date) > (p_after_widget, p_after_day))
    order by d.widget_id, d.usage_date
    limit 500 -- Keep in sync with the api-client cursor loop.
  )
  -- One scalar result keeps PostgREST's relation row limit out of pagination.
  select coalesce(jsonb_agg(page order by page.widget_id, page.usage_date), '[]'::jsonb) from page;
$$;

revoke all on function public.list_widget_usage_days(uuid, date, uuid, date)
  from public, anon, authenticated, service_role;
grant execute on function public.list_widget_usage_days(uuid, date, uuid, date) to authenticated;

notify pgrst, 'reload schema';
commit;
