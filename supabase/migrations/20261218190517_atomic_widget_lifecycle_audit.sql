begin;
set local lock_timeout = '5s';

create function public.set_widget_lifecycle(
  p_widget_id uuid, p_owner_id uuid, p_expected_status text, p_status text,
  p_deleted_at timestamptz
)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  with changed as (
    update public.widgets
    set status = p_status, deleted_at = p_deleted_at, updated_at = now()
    where id = p_widget_id and owner_id = p_owner_id and status = p_expected_status
      and deleted_at is null
      and (p_status <> p_expected_status or p_deleted_at is not null)
      and (p_deleted_at is null or p_status = 'archived')
    returning id
  ), logged as (
    insert into public.audit_logs (widget_id, actor_user_id, action, metadata)
    select id, p_owner_id, 'widget.changed', jsonb_build_object(
      'lifecycle', jsonb_build_object(
        'from', p_expected_status, 'to', p_status, 'deleted', p_deleted_at is not null
      )
    )
    from changed
    returning 1
  )
  select exists (select 1 from logged);
$$;

revoke all on function public.set_widget_lifecycle(uuid, uuid, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.set_widget_lifecycle(uuid, uuid, text, text, timestamptz)
  to service_role;

notify pgrst, 'reload schema';
commit;
