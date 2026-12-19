begin;
set local lock_timeout = '5s';

create or replace function public.respond_to_widget_invitation(
  p_invitation_id uuid, p_token text, p_user_id uuid, p_accept boolean,
  p_owner_id uuid, p_role public.widget_role, p_notice jsonb
)
returns setof public.notifications
language plpgsql
set search_path = ''
as $$
declare
  invitation public.widget_invitations;
  widget public.widgets;
begin
  select * into invitation from public.widget_invitations where id = p_invitation_id;
  if not found then
    raise exception 'invitation_not_available' using errcode = 'PT404';
  end if;
  if p_accept and not private.matches_invitation_email(p_user_id, invitation.email) then
    raise exception 'invitation_wrong_account' using errcode = 'PT403';
  end if;
  select * into widget from public.widgets where id = invitation.widget_id for no key update;
  if not found or widget.deleted_at is not null then
    raise exception 'invitation_not_available' using errcode = 'PT404';
  end if;

  select * into invitation from public.widget_invitations where id = p_invitation_id for update;
  if not found or (p_token is not null and invitation.token <> p_token) then
    raise exception 'invitation_not_available' using errcode = 'PT404';
  end if;
  if p_accept and invitation.status = 'accepted' and invitation.accepted_by = p_user_id then
    if widget.owner_id = p_user_id or exists (
      select 1 from public.widget_collaborators
      where widget_id = widget.id and user_id = p_user_id and accepted
    ) then
      return;
    end if;
    raise exception 'invitation_not_available' using errcode = 'PT404';
  end if;
  if not p_accept and invitation.status = 'declined' then
    return;
  end if;
  if invitation.status <> 'pending' or invitation.expires_at <= now()
    or widget.owner_id <> p_owner_id or invitation.role <> p_role then
    raise exception 'invitation_changed' using errcode = 'PT409';
  end if;

  if p_accept then
    update public.widget_invitations set status = 'accepted', accepted_at = now(),
      accepted_by = p_user_id where id = invitation.id;
    if p_user_id = widget.owner_id then
      raise exception 'invitation_changed' using errcode = 'PT409';
    end if;
    update public.widget_collaborators
    set accepted = true, accepted_at = now(), role = invitation.role, invitation_id = invitation.id
    where widget_id = widget.id and user_id = p_user_id and not accepted;
    if not found and not exists (
      select 1 from public.widget_collaborators where widget_id = widget.id and user_id = p_user_id
    ) then
      insert into public.widget_collaborators (widget_id, user_id, role, accepted, accepted_at, invitation_id)
      values (widget.id, p_user_id, invitation.role, true, now(), invitation.id);
    end if;
  else
    update public.widget_invitations set status = 'declined', declined_at = now()
    where id = invitation.id;
  end if;

  -- Token-only declines have no authenticated actor. The service-role insert
  -- uses the existing nullable actor posture for invitation lifecycle events.
  insert into public.audit_logs (widget_id, actor_user_id, action, metadata)
  values (widget.id, p_user_id,
    case when p_accept then 'collaborator.added'::public.audit_action
         else 'collaborator.invite_declined'::public.audit_action end,
    jsonb_build_object('invitationId', invitation.id, 'role', invitation.role));

  return next private.reserve_widget_invite_notice(p_notice);
end;
$$;

commit;
