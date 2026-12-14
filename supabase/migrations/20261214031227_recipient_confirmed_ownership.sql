alter type public.audit_action add value if not exists 'ownership.transfer_requested';
alter type public.audit_action add value if not exists 'ownership.transfer_declined';
alter type public.audit_action add value if not exists 'ownership.transfer_canceled';

create table public.widget_ownership_transfers (
  id uuid primary key default gen_random_uuid(),
  widget_id uuid not null unique references public.widgets (id) on delete cascade,
  owner_id uuid not null references public.users (id) on delete cascade,
  recipient_id uuid not null references public.users (id) on delete cascade,
  membership_id uuid references public.widget_collaborators (id) on delete set null,
  status text not null default 'pending' check (status in ('pending','accepted','declined','canceled')),
  requested_at timestamptz not null default now(),
  expires_at timestamptz not null
);

alter table public.widget_ownership_transfers enable row level security;
revoke all on public.widget_ownership_transfers from public, anon, authenticated;
grant select, insert, update, delete on public.widget_ownership_transfers to service_role;

create function public.request_widget_ownership_transfer(
  p_widget_id uuid, p_owner_id uuid, p_recipient_id uuid, p_notice jsonb
)
returns setof public.notifications
language plpgsql
set search_path = ''
as $$
declare
  widget public.widgets;
  existing public.widget_ownership_transfers;
  member_id uuid;
  transfer_id uuid;
begin
  select * into widget from public.widgets where id = p_widget_id for no key update;
  if not found then
    raise exception 'ownership_transfer_widget_not_found' using errcode = 'P0001';
  end if;
  if widget.deleted_at is not null or widget.owner_id <> p_owner_id then
    raise exception 'ownership_transfer_conflict' using errcode = 'P0001';
  end if;
  if widget.owner_id = p_recipient_id then
    raise exception 'ownership_transfer_target_is_current_owner' using errcode = 'P0001';
  end if;

  select c.id into member_id from public.widget_collaborators c
  where c.widget_id = widget.id and c.user_id = p_recipient_id and c.accepted for update;
  if not found then
    raise exception 'ownership_transfer_target_not_accepted_collaborator' using errcode = 'P0001';
  end if;
  select * into existing from public.widget_ownership_transfers
  where widget_id = widget.id for update;

  if existing.status = 'pending' and existing.expires_at > now()
    and existing.owner_id = widget.owner_id and existing.membership_id is not null then
    if existing.membership_id = member_id then return; end if;
    raise exception 'ownership_transfer_already_requested' using errcode = 'PT409';
  end if;

  insert into public.widget_ownership_transfers (widget_id, owner_id, recipient_id, membership_id, expires_at)
  values (widget.id, p_owner_id, p_recipient_id, member_id, now() + interval '7 days')
  on conflict (widget_id) do update set id = gen_random_uuid(), owner_id = excluded.owner_id,
    recipient_id = excluded.recipient_id, membership_id = excluded.membership_id,
    status = 'pending', requested_at = now(), expires_at = excluded.expires_at
  returning id into transfer_id;

  insert into public.audit_logs (widget_id, actor_user_id, action, metadata)
  values (widget.id, p_owner_id, 'ownership.transfer_requested',
    jsonb_build_object('transferId', transfer_id, 'recipientId', p_recipient_id));
  return next private.reserve_widget_invite_notice(p_notice);
end;
$$;

create function public.respond_to_widget_ownership_transfer(
  p_widget_id uuid, p_transfer_id uuid, p_actor_id uuid, p_action text,
  p_confirmed boolean, p_notices jsonb
)
returns setof public.notifications
language plpgsql
set search_path = ''
as $$
declare
  widget public.widgets;
  transfer public.widget_ownership_transfers;
  seat_limit integer;
  seats integer;
begin
  select * into widget from public.widgets where id = p_widget_id for update;
  select * into transfer from public.widget_ownership_transfers
  where id = p_transfer_id and widget_id = p_widget_id for update;
  if not found or p_actor_id is distinct from
    (case when p_action = 'cancel' then transfer.owner_id else transfer.recipient_id end) then
    raise exception 'ownership_transfer_widget_not_found' using errcode = 'P0001';
  end if;
  if transfer.status =
      (case p_action when 'accept' then 'accepted' when 'decline' then 'declined' else 'canceled' end) then
    return;
  end if;
  if transfer.status <> 'pending' or transfer.expires_at <= now()
    or widget.deleted_at is not null or widget.owner_id <> transfer.owner_id then
    raise exception 'ownership_transfer_conflict' using errcode = 'P0001';
  end if;

  case p_action
    when 'accept' then
      if p_confirmed is distinct from true then
        raise exception 'ownership_transfer_not_confirmed' using errcode = 'P0001';
      end if;
      if transfer.membership_id is null then
        raise exception 'ownership_transfer_target_not_accepted_collaborator' using errcode = 'P0001';
      end if;

      -- The existing transfer RPC checks widget and membership quotas. Include
      -- invitation reservations in the recipient's footprint under the same lock.
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(widget.id::text));
      select private.max_collaborators_for_tier(coalesce(
        private.entitled_tier_for_status(s.tier::text, s.status::text), 'free'))
        into seat_limit from public.users u left join public.subscriptions s on s.user_id = u.id
        where u.id = transfer.recipient_id;
      if seat_limit is not null then
        select
          (select count(*) from public.widget_collaborators c
           where c.widget_id = widget.id and c.user_id <> widget.owner_id)
          + (select count(*) from public.widget_invitations i
             where i.widget_id = widget.id and i.status = 'pending' and i.expires_at > now())
        into seats;
        if seats > seat_limit then
          raise exception 'ownership_transfer_collaborator_quota_exceeded' using errcode = 'P0001';
        end if;
      end if;

      return query select n.* from public.mutate_widget_collaboration(
        widget.id, transfer.owner_id, transfer.owner_id, transfer.recipient_id,
        'transfer', null, null, true, p_notices
      ) n;
      update public.widget_ownership_transfers set status = 'accepted' where id = transfer.id;
    when 'decline', 'cancel' then
      update public.widget_ownership_transfers
      set status = case p_action when 'decline' then 'declined' else 'canceled' end
      where id = transfer.id;
      insert into public.audit_logs (widget_id, actor_user_id, action, metadata)
      values (widget.id, p_actor_id,
        (case p_action when 'decline' then 'ownership.transfer_declined'
          else 'ownership.transfer_canceled' end)::public.audit_action,
        jsonb_build_object('transferId', transfer.id));
    else
      raise exception 'ownership_transfer_invalid_input' using errcode = 'P0001';
  end case;
end;
$$;

revoke all on function public.request_widget_ownership_transfer(uuid, uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.request_widget_ownership_transfer(uuid, uuid, uuid, jsonb)
  to service_role;
revoke all on function public.respond_to_widget_ownership_transfer(uuid, uuid, uuid, text, boolean, jsonb)
  from public, anon, authenticated;
grant execute on function public.respond_to_widget_ownership_transfer(uuid, uuid, uuid, text, boolean, jsonb)
  to service_role;

-- A lifecycle change retires stale offers. Ownership confirmation updates its
-- own reservation to accepted in the same transaction as the widget update.
create function private.retire_widget_ownership_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.widget_ownership_transfers
  set status = 'canceled' where widget_id = new.id and status = 'pending';
  return new;
end;
$$;

revoke all on function private.retire_widget_ownership_request() from public, anon, authenticated;
create trigger widgets_retire_ownership_request
  after update of status, deleted_at on public.widgets
  for each row when (old.status is distinct from new.status or old.deleted_at is distinct from new.deleted_at)
  execute function private.retire_widget_ownership_request();

notify pgrst, 'reload schema';
