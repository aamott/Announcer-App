begin;
set local lock_timeout = '5s';

-- Browser consent creates the same scoped connection used by the pilot tools.
-- Only OAuth connections have a provider grant ID, set on the first code exchange.
alter table private.agent_connections
  add column oauth boolean not null default false,
  add column provider_grant_id text;

create function public.issue_agent_oauth_connection(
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
  update private.agent_connections set oauth = true, expires_at = now() + interval '30 days'
  where id = p_id;
  return 'approved';
end;
$$;

-- Only the provider's token callback can bind a grant, and only to the connection
-- that issued it. Revalidate on refresh so revoked access cannot keep renewing.
create function public.validate_agent_oauth_grant(p_id uuid, p_hash text, p_grant text)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
begin
  if p_grant is null or length(p_grant) not between 1 and 100 then return false; end if;
  update private.agent_connections c set provider_grant_id = p_grant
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

create function public.list_agent_oauth_connections(p_owner uuid)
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
      and c.revoked_at is null and c.expires_at > now()
    order by c.expires_at desc
    limit 10
  ) as active;
$$;

create function public.revoke_agent_oauth_connection(p_owner uuid, p_id uuid)
returns text
language sql security definer
set search_path = ''
as $$
  update private.agent_connections set revoked_at = coalesce(revoked_at, now())
  where id = p_id and owner_id = p_owner and oauth
  returning provider_grant_id;
$$;

revoke all on function
  public.issue_agent_oauth_connection(uuid, uuid, text, text, boolean, uuid[]),
  public.validate_agent_oauth_grant(uuid, text, text),
  public.list_agent_oauth_connections(uuid),
  public.revoke_agent_oauth_connection(uuid, uuid)
  from public, anon, authenticated;
grant execute on function
  public.issue_agent_oauth_connection(uuid, uuid, text, text, boolean, uuid[]),
  public.validate_agent_oauth_grant(uuid, text, text),
  public.list_agent_oauth_connections(uuid),
  public.revoke_agent_oauth_connection(uuid, uuid)
  to service_role;

notify pgrst, 'reload schema';
commit;
