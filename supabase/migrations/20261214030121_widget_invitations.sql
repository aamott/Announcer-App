create table public.widget_invitations (
  id uuid primary key default gen_random_uuid(),
  widget_id uuid not null references public.widgets (id) on delete cascade,
  email text not null check (email = lower(email)),
  role public.widget_role not null check (role <> 'owner'),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'revoked')),
  token text not null unique check (length(token) = 43),
  invited_by uuid references public.users (id) on delete set null,
  inviter_email text not null,
  inviter_display_name text,
  invited_at timestamptz not null default now(),
  last_sent_at timestamptz not null default now(),
  expires_at timestamptz not null,
  send_count integer not null default 1,
  accepted_at timestamptz,
  accepted_by uuid references public.users (id) on delete set null,
  declined_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references public.users (id) on delete set null,
  unique (widget_id, email)
);

alter table public.widget_invitations enable row level security;
revoke all on public.widget_invitations from public, anon, authenticated;
grant select, insert, update, delete on public.widget_invitations to service_role;

create index widget_invitations_pending_email_idx
  on public.widget_invitations (email, expires_at) where status = 'pending';
create index widget_invitations_pending_expiry_idx
  on public.widget_invitations (widget_id, expires_at) where status = 'pending';

alter table public.widget_collaborators
  add column invitation_id uuid references public.widget_invitations (id) on delete set null;
create unique index widget_collaborators_invitation_id_idx
  on public.widget_collaborators (invitation_id) where invitation_id is not null;

-- Both seat-consuming tables use the existing quota serialization key.
create function private.assert_collaborator_seat_available(p_widget_id uuid, p_invitation_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  owner_tier text;
  seat_limit integer;
  seats integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_widget_id::text));

  select coalesce(private.entitled_tier_for_status(s.tier::text, s.status::text), 'free')
  into owner_tier
  from public.widgets w left join public.subscriptions s on s.user_id = w.owner_id
  where w.id = p_widget_id;

  seat_limit := private.max_collaborators_for_tier(owner_tier);
  if seat_limit is null then
    return;
  end if;

  select
    (select count(*) from public.widget_collaborators c where c.widget_id = p_widget_id)
    + (select count(*) from public.widget_invitations i
       where i.widget_id = p_widget_id and i.status = 'pending' and i.expires_at > now()
       and i.id is distinct from p_invitation_id)
  into seats;

  if seats >= seat_limit then
    raise exception 'tier_limit_exceeded: % plan allows at most % collaborators per widget',
      owner_tier, seat_limit using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function private.assert_collaborator_seat_available(uuid, uuid)
  from public, anon, authenticated;

create or replace function public.enforce_collaborator_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assert_collaborator_seat_available(new.widget_id, null);
  return new;
end;
$$;

create function private.enforce_invitation_quota()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'pending' and new.expires_at > now() then
    if tg_op = 'INSERT' or old.status <> 'pending' or old.expires_at <= now() then
      perform private.assert_collaborator_seat_available(new.widget_id, new.id);
    end if;
  end if;
  return new;
end;
$$;

grant execute on function private.assert_collaborator_seat_available(uuid, uuid) to service_role;
revoke all on function private.enforce_invitation_quota() from public, anon, authenticated;
create trigger widget_invitations_enforce_quota
  before insert or update of status, expires_at on public.widget_invitations
  for each row execute function private.enforce_invitation_quota();

-- Only a service caller can ask the private helper to check the Auth identity.
-- Lock it until the invite response commits so email changes cannot race acceptance.
create function private.matches_invitation_email(p_user_id uuid, p_email text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u where u.id = p_user_id
    and lower(u.email) = p_email and u.email_confirmed_at is not null
    and nullif(u.email_change, '') is null
    for share
  );
$$;

revoke all on function private.matches_invitation_email(uuid, text) from public, anon, authenticated;
grant execute on function private.matches_invitation_email(uuid, text) to service_role;

create function private.reserve_widget_invite_notice(p_notice jsonb)
returns public.notifications
language sql
set search_path = ''
as $$
  select jsonb_populate_record(null::public.notifications, public.create_email_notification(
    (p_notice ->> 'userId')::uuid, p_notice ->> 'recipientEmail',
    p_notice ->> 'kind', p_notice -> 'payload'
  ) -> 'record');
$$;

revoke all on function private.reserve_widget_invite_notice(jsonb) from public, anon, authenticated;
grant execute on function private.reserve_widget_invite_notice(jsonb) to service_role;

create index audit_logs_invite_sender_idx on public.audit_logs (actor_user_id, created_at)
  where action in ('collaborator.invited', 'collaborator.invite_resent');

create function private.enforce_invitation_mail_limit(p_owner_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner_id::text, 29341));
  if (
    select count(*) from public.audit_logs
    where actor_user_id = p_owner_id and action in ('collaborator.invited', 'collaborator.invite_resent')
      and created_at > now() - interval '24 hours'
  ) >= 20 then
    raise exception 'invitation_email_limit' using errcode = 'PT429';
  end if;
end;
$$;

revoke all on function private.enforce_invitation_mail_limit(uuid) from public, anon, authenticated;
grant execute on function private.enforce_invitation_mail_limit(uuid) to service_role;

create function public.create_widget_invitation(
  p_widget_id uuid, p_owner_id uuid, p_email text, p_role public.widget_role,
  p_token text, p_notice jsonb
)
returns setof public.notifications
language plpgsql
set search_path = ''
as $$
declare
  widget public.widgets;
  inviter public.users;
  invitation_id uuid;
begin
  select * into widget from public.widgets where id = p_widget_id for no key update;
  if not found or widget.deleted_at is not null or widget.owner_id <> p_owner_id then
    raise exception 'sharing_changed' using errcode = 'PT409';
  end if;

  perform private.enforce_invitation_mail_limit(p_owner_id);
  select * into inviter from public.users where id = p_owner_id;
  if lower(inviter.email) = p_email or exists (
    select 1 from public.widget_collaborators c join public.users u on u.id = c.user_id
    where c.widget_id = p_widget_id and c.accepted and lower(u.email) = p_email
  ) then
    raise exception 'already_sharing' using errcode = 'PT409';
  end if;

  -- Update before INSERT so a still-live reservation does not consume another seat.
  update public.widget_invitations
  set role = p_role, status = 'pending', token = p_token,
      invited_by = inviter.id, inviter_email = inviter.email, inviter_display_name = inviter.display_name,
      invited_at = now(), last_sent_at = now(), expires_at = now() + interval '30 days',
      send_count = 1, accepted_at = null, accepted_by = null, declined_at = null,
      revoked_at = null, revoked_by = null
  where widget_id = p_widget_id and email = p_email
    and (status <> 'pending' or expires_at <= now())
  returning id into invitation_id;

  if not found then
    if exists (select 1 from public.widget_invitations where widget_id = p_widget_id and email = p_email) then
      raise exception 'already_sharing' using errcode = 'PT409';
    end if;
    insert into public.widget_invitations (
      widget_id, email, role, token, invited_by, inviter_email, inviter_display_name, expires_at
    ) values (
      p_widget_id, p_email, p_role, p_token, inviter.id, inviter.email, inviter.display_name,
      now() + interval '30 days'
    ) returning id into invitation_id;
  end if;

  insert into public.audit_logs (widget_id, actor_user_id, action, metadata)
  values (p_widget_id, p_owner_id, 'collaborator.invited',
    jsonb_build_object('invitationId', invitation_id, 'email', p_email, 'role', p_role));

  return next private.reserve_widget_invite_notice(p_notice);
end;
$$;

-- The caller resolves the invitation and renders the owner's email before the
-- write. Recheck both the reservation and its recipient under lock.
create function public.respond_to_widget_invitation(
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
  if (p_accept and invitation.status = 'accepted' and invitation.accepted_by = p_user_id)
    or (not p_accept and invitation.status = 'declined') then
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

revoke all on function public.create_widget_invitation(uuid, uuid, text, public.widget_role, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_widget_invitation(uuid, uuid, text, public.widget_role, text, jsonb)
  to service_role;
revoke all on function public.respond_to_widget_invitation(uuid, text, uuid, boolean, uuid, public.widget_role, jsonb)
  from public, anon, authenticated;
grant execute on function public.respond_to_widget_invitation(uuid, text, uuid, boolean, uuid, public.widget_role, jsonb)
  to service_role;

create function public.manage_widget_invitation(
  p_widget_id uuid, p_invitation_id uuid, p_owner_id uuid, p_token text,
  p_action text, p_role public.widget_role, p_next_token text, p_notice jsonb
)
returns setof public.notifications
language plpgsql
set search_path = ''
as $$
declare
  invitation public.widget_invitations;
  widget public.widgets;
  action public.audit_action;
begin
  select * into widget from public.widgets where id = p_widget_id for no key update;
  if not found or widget.deleted_at is not null or widget.owner_id <> p_owner_id then
    raise exception 'sharing_changed' using errcode = 'PT409';
  end if;

  select * into invitation from public.widget_invitations
  where widget_id = p_widget_id and id = p_invitation_id for update;
  if not found or invitation.token <> p_token or invitation.status <> 'pending' then
    raise exception 'invitation_changed' using errcode = 'PT409';
  end if;

  case p_action
    when 'role' then
      if p_role = invitation.role then return; end if;
      update public.widget_invitations set role = p_role where id = invitation.id;
      action := 'role.changed';
    when 'revoke' then
      update public.widget_invitations
      set status = 'revoked', revoked_at = now(), revoked_by = p_owner_id where id = invitation.id;
      action := 'collaborator.invite_revoked';
    when 'resend' then
      if invitation.last_sent_at > now() - interval '10 minutes' then
        raise exception 'invitation_resend_cooldown' using errcode = 'PT429';
      end if;
      if invitation.role <> p_role or
        ((invitation.expires_at <= now()) is distinct from (p_next_token <> invitation.token)) then
        raise exception 'invitation_changed' using errcode = 'PT409';
      end if;
      perform private.enforce_invitation_mail_limit(p_owner_id);
      update public.widget_invitations set token = p_next_token,
        expires_at = case when expires_at <= now() then now() + interval '30 days' else expires_at end,
        last_sent_at = now(), send_count = send_count + 1 where id = invitation.id;
      action := 'collaborator.invite_resent';
    else
      raise exception 'invalid_invitation_action' using errcode = 'PT400';
  end case;

  insert into public.audit_logs (widget_id, actor_user_id, action, metadata)
  values (p_widget_id, p_owner_id, action,
    jsonb_build_object('invitationId', invitation.id, 'from', invitation.role, 'to', p_role));
  if p_notice is not null then
    return next private.reserve_widget_invite_notice(p_notice);
  end if;
end;
$$;

revoke all on function public.manage_widget_invitation(uuid, uuid, uuid, text, text, public.widget_role, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.manage_widget_invitation(uuid, uuid, uuid, text, text, public.widget_role, text, jsonb)
  to service_role;

notify pgrst, 'reload schema';
