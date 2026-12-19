begin;
set local lock_timeout = '5s';

-- Keep both documents in the POST body and apply the same privileges, RLS and
-- triggers as a browser table update.
create function public.update_widget_config(
  p_widget_id uuid, p_expected_config jsonb, p_config jsonb
)
returns setof public.widgets
language sql
security invoker
set search_path = ''
as $$
  update public.widgets
  set config = p_config, updated_at = now()
  where id = p_widget_id and deleted_at is null and config = p_expected_config
  returning *;
$$;

revoke all on function public.update_widget_config(uuid, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.update_widget_config(uuid, jsonb, jsonb)
  to authenticated;

notify pgrst, 'reload schema';
commit;
