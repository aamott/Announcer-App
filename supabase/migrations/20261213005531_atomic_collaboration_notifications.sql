-- The worker renders the notices. The database verifies the state used to
-- render them and commits the change, audit, and delivery reservation together.
create function public.mutate_widget_collaboration(
  p_widget_id uuid,
  p_actor_user_id uuid,
  p_owner_id uuid,
  p_user_id uuid,
  p_action text,
  p_role public.widget_role,
  p_previous jsonb,
  p_confirmed boolean,
  p_emails jsonb
)
returns setof public.notifications
language plpgsql
security invoker
set search_path = ''
as $$
declare
  widget public.widgets;
  member public.widget_collaborators;
  audit_action public.audit_action;
  audit_metadata jsonb;
  email_count integer := 1;
begin
  if p_action = 'transfer' then
    -- The existing RPC owns transfer validation, reconciliation, and audit.
    perform public.transfer_widget_ownership(
      p_widget_id, p_actor_user_id, p_user_id, p_confirmed
    );
    email_count := 2;
  else
    -- Serialize with transfer and deletion, while allowing FK key-share locks.
    select w.* into widget from public.widgets w where w.id = p_widget_id for no key update;
    if not found or widget.deleted_at is not null or widget.owner_id is distinct from p_owner_id
       or p_actor_user_id is distinct from
          (case when p_action = 'accept' then p_user_id else widget.owner_id end) then
      raise exception 'collaboration_state_changed' using errcode = 'PT409';
    end if;

    if p_action in ('invite', 'role') and (p_role is null or p_role = 'owner') then
      raise exception 'invalid_collaboration_role';
    end if;

    if p_action <> 'invite' then
      select c.* into member from public.widget_collaborators c
      where c.widget_id = p_widget_id and c.user_id = p_user_id for update;
      if not found or member.id is distinct from (p_previous ->> 'id')::uuid then
        raise exception 'collaboration_state_changed' using errcode = 'PT409';
      end if;
      if (p_action = 'accept' and member.accepted) or (p_action = 'role' and member.role = p_role) then
        return;
      end if;
      if member.role is distinct from (p_previous ->> 'role')::public.widget_role
         or member.accepted is distinct from (p_previous ->> 'accepted')::boolean then
        raise exception 'collaboration_state_changed' using errcode = 'PT409';
      end if;
    end if;

    case p_action
      when 'invite' then
        if p_user_id = widget.owner_id then
          raise exception 'collaboration_state_changed' using errcode = 'PT409';
        end if;
        insert into public.widget_collaborators (widget_id, user_id, role)
        values (p_widget_id, p_user_id, p_role);
        audit_action := 'widget.shared';
        audit_metadata := jsonb_build_object('invitedUserId', p_user_id,
          'email', (select u.email from public.users u where u.id = p_user_id),
          'role', p_role, 'accepted', false);
      when 'role' then
        update public.widget_collaborators set role = p_role where id = member.id;
        audit_action := 'role.changed';
        audit_metadata := jsonb_build_object('targetUserId', p_user_id, 'from', member.role, 'to', p_role);
        email_count := member.accepted::integer;
      when 'remove' then
        delete from public.widget_collaborators where id = member.id;
        audit_action := 'collaborator.removed';
        audit_metadata := jsonb_build_object('targetUserId', p_user_id, 'role', member.role);
        email_count := member.accepted::integer;
      when 'accept' then
        update public.widget_collaborators set accepted = true, accepted_at = now() where id = member.id;
        audit_action := 'collaborator.added';
        audit_metadata := jsonb_build_object('role', member.role);
    end case;

    insert into public.audit_logs (widget_id, actor_user_id, action, metadata)
    values (p_widget_id, p_actor_user_id, audit_action, audit_metadata);
  end if;

  if jsonb_typeof(p_emails) is distinct from 'array' or jsonb_array_length(p_emails) <> email_count then
    raise exception 'invalid_collaboration_notification_count';
  end if;

  -- The guarded transition is the deduplication boundary. Each committed
  -- change gets its own row, including a genuine re-invite or repeated role
  -- change. Reserving attempt one here allows immediate delivery without a claim
  -- request, while the hourly job can recover a lost response or interrupted send.
  return query
    select n.*
    from jsonb_to_recordset(p_emails) as e("userId" uuid, "recipientEmail" text, kind text, payload jsonb)
    cross join lateral public.create_email_notification(
      e."userId", e."recipientEmail", e.kind, e.payload - 'idempotencyKey'
    ) as reservation(result)
    cross join lateral jsonb_populate_record(null::public.notifications, reservation.result -> 'record') as n;
end;
$$;

revoke all on function public.mutate_widget_collaboration(
  uuid, uuid, uuid, uuid, text, public.widget_role, jsonb, boolean, jsonb
) from public, anon, authenticated;
grant execute on function public.mutate_widget_collaboration(
  uuid, uuid, uuid, uuid, text, public.widget_role, jsonb, boolean, jsonb
) to service_role;

notify pgrst, 'reload schema';
