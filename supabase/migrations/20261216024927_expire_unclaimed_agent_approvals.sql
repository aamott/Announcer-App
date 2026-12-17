begin;
set local lock_timeout = '5s';

-- Consent can finish in the browser even if the client never redeems its code.
-- Start the 30-day lifetime when the client connects, not when approval is clicked.
update private.agent_connections
set expires_at = least(expires_at, now() + interval '10 minutes')
where oauth and provider_grant_id is null;

create or replace function public.issue_agent_oauth_connection(
  p_id uuid, p_owner uuid, p_name text, p_hash text, p_can_draft boolean, p_widgets uuid[]
)
returns text
language plpgsql security definer
set search_path = ''
as $$
begin
  -- Serialize an owner's approvals so double-submit and concurrent clients cannot exceed the cap.
  perform 1 from public.users where id = p_owner for update;
  if not found then return 'unavailable'; end if;
  delete from private.agent_connections
  where owner_id = p_owner and oauth and expires_at <= now();
  if exists (select 1 from private.agent_connections where id = p_id) then return 'used'; end if;
  if (select count(*) from private.agent_connections
    where owner_id = p_owner and oauth and revoked_at is null) >= 10 then
    return 'connection_limit';
  end if;
  begin
    perform public.issue_agent_pilot_connection(p_id, p_owner, p_name, p_hash, p_can_draft, p_widgets);
  exception when check_violation then
    return 'unavailable';
  when unique_violation then
    return 'used';
  end;
  update private.agent_connections set oauth = true, expires_at = now() + interval '10 minutes'
  where id = p_id;
  return 'approved';
end;
$$;

-- Only the provider's token callback can bind a grant, and only to the connection
-- that issued it. Revalidate on refresh so revoked access cannot keep renewing.
create or replace function public.validate_agent_oauth_grant(p_id uuid, p_hash text, p_grant text)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  if p_grant is null or length(p_grant) not between 1 and 100 then return false; end if;
  update private.agent_connections c set provider_grant_id = p_grant, expires_at = now() + interval '30 days'
  where c.id = p_id and c.token_hash = p_hash and c.oauth and c.revoked_at is null
    and c.expires_at > now() and c.provider_grant_id is null
    and exists (select 1 from private.agent_widgets g where g.connection_id = c.id);
  if found then return true; end if;
  return exists (
    select 1 from private.agent_connections c
    where c.id = p_id and c.token_hash = p_hash and c.provider_grant_id = p_grant
      and c.oauth and c.revoked_at is null and c.expires_at > now()
      and exists (select 1 from private.agent_widgets g where g.connection_id = c.id)
  );
end;
$$;

create or replace function public.list_agent_oauth_connections(p_owner uuid)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(connection order by connection->>'expiresAt' desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', c.id, 'name', c.name, 'canDraft', c.can_draft, 'expiresAt', c.expires_at,
      'widgets', coalesce((
        select jsonb_agg(jsonb_build_object('id', w.id, 'name',
          private.clip_public_widget_text(w.name, 512)) order by w.name, w.id)
        from private.agent_widgets g join public.widgets w on w.id = g.widget_id
        where g.connection_id = c.id and w.owner_id = p_owner and w.deleted_at is null
          and w.status <> 'archived'
      ), '[]'::jsonb)
    ) as connection
    from private.agent_connections c where c.owner_id = p_owner and c.oauth
      and c.revoked_at is null and c.expires_at > now() and c.provider_grant_id is not null
    order by c.expires_at desc
    limit 10
  ) as active;
$$;

notify pgrst, 'reload schema';
commit;
