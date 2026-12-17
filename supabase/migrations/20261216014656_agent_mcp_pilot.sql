begin;
set local lock_timeout = '5s';

create table private.agent_connections (
  id uuid primary key,
  owner_id uuid not null references public.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  can_draft boolean not null,
  expires_at timestamptz not null default (now() + interval '1 day'),
  revoked_at timestamptz
);
create index agent_connections_owner_idx on private.agent_connections(owner_id);
alter table private.agent_connections enable row level security;

create table private.agent_widgets (
  connection_id uuid not null references private.agent_connections(id) on delete cascade,
  widget_id uuid not null references public.widgets(id) on delete cascade,
  primary key (connection_id, widget_id)
);
create index agent_widgets_widget_idx on private.agent_widgets(widget_id);
alter table private.agent_widgets enable row level security;

create table private.agent_draft_requests (
  connection_id uuid not null references private.agent_connections(id) on delete cascade,
  request_id uuid not null,
  entry_id uuid not null,
  fingerprint bytea not null,
  primary key (connection_id, request_id)
);
alter table private.agent_draft_requests enable row level security;
revoke all on private.agent_connections, private.agent_widgets, private.agent_draft_requests
  from public, anon, authenticated, service_role;

alter table public.announcements
  add column agent_connection_id uuid,
  add column agent_connection_name text,
  add column agent_revision uuid;

-- Retain existing browser inserts while reserving attribution and version for trusted code.
revoke insert on public.announcements from authenticated;
grant insert (id, widget_id, title, content, published, sort_order, created_at, updated_at, starts_at, ends_at)
  on public.announcements to authenticated;

create function private.advance_agent_draft_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.agent_revision := gen_random_uuid();
  return new;
end;
$$;
revoke all on function private.advance_agent_draft_revision() from public, anon, authenticated;
create trigger advance_agent_draft_revision before update on public.announcements
  for each row when (old.agent_connection_id is not null)
  execute function private.advance_agent_draft_revision();

create function private.retire_agent_widget_access()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from private.agent_widgets where widget_id = new.id;
  return null;
end;
$$;
revoke all on function private.retire_agent_widget_access() from public, anon, authenticated;
create trigger retire_agent_widget_access after update of owner_id, deleted_at on public.widgets
  for each row when (old.owner_id is distinct from new.owner_id or
    (old.deleted_at is null and new.deleted_at is not null))
  execute function private.retire_agent_widget_access();

create function public.issue_agent_pilot_connection(
  p_id uuid, p_owner uuid, p_name text, p_hash text, p_can_draft boolean, p_widgets uuid[]
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  widget_count integer;
begin
  perform w.id from public.widgets w
  where w.id = any(p_widgets) and w.owner_id = p_owner
    and w.deleted_at is null and w.status <> 'archived'
  order by w.id for share;
  get diagnostics widget_count = row_count;
  if widget_count not between 1 and 20 or widget_count is distinct from cardinality(p_widgets) then
    raise check_violation using message = 'Select 1 to 20 distinct widgets owned by the connection owner.';
  end if;
  insert into private.agent_connections (id, owner_id, name, token_hash, can_draft)
  values (p_id, p_owner, btrim(p_name), p_hash, p_can_draft);
  insert into private.agent_widgets select p_id, unnest(p_widgets);
end;
$$;
revoke all on function public.issue_agent_pilot_connection(uuid, uuid, text, text, boolean, uuid[])
  from public, anon, authenticated;
grant execute on function public.issue_agent_pilot_connection(uuid, uuid, text, text, boolean, uuid[])
  to service_role;

-- Keep the revoked connection through expiry. Attribution on drafts survives revocation and cleanup.
create function public.revoke_agent_pilot_connection(p_id uuid)
returns void
language sql security definer
set search_path = ''
as $$
  update private.agent_connections set revoked_at = now() where id = p_id and revoked_at is null;
$$;
revoke all on function public.revoke_agent_pilot_connection(uuid) from public, anon, authenticated;
grant execute on function public.revoke_agent_pilot_connection(uuid) to service_role;

create function private.agent_entry_visible(
  p_entry public.announcements, p_widget_active boolean, p_connection uuid
)
returns boolean
language sql stable
set search_path = ''
as $$
  select (p_widget_active and p_entry.published and
    (p_entry.starts_at is null or p_entry.starts_at <= now()) and
    (p_entry.ends_at is null or p_entry.ends_at > now()))
    or (not p_entry.published and p_entry.agent_connection_id = p_connection);
$$;
revoke all on function private.agent_entry_visible(public.announcements, boolean, uuid)
  from public, anon, authenticated;

create function private.agent_entry_result(p_entry public.announcements, p_excerpt boolean)
returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p_entry.id, 'widgetId', p_entry.widget_id,
    'state', case when p_entry.published then 'published' else 'draft' end,
    'version', p_entry.agent_revision, 'createdAt', p_entry.created_at
  ) || case when p_excerpt then jsonb_build_object(
    'title', private.clip_public_widget_text(p_entry.title, 512),
    'excerpt', private.clip_public_widget_text(p_entry.content, 512)
  ) else jsonb_build_object(
    'title', private.clip_public_widget_text(p_entry.title, 2048),
    'body', private.clip_public_widget_text(p_entry.content, 8064),
    'textClipped', octet_length(to_jsonb(p_entry.title)::text) > 2048
      or octet_length(to_jsonb(p_entry.content)::text) > 8064
  ) end;
$$;
revoke all on function private.agent_entry_result(public.announcements, boolean)
  from public, anon, authenticated;

-- One gateway round trip per data tool. Accept only an edge-verified credential digest.
create function public.run_agent_mcp_tool(
  p_connection uuid, p_hash text, p_operation text, p_input jsonb
)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  connection private.agent_connections;
  widget public.widgets;
  entry public.announcements;
  receipt private.agent_draft_requests;
  target_widget uuid := (p_input->>'widgetId')::uuid;
  target_entry uuid := (p_input->>'entryId')::uuid;
  revision uuid := (p_input->>'expectedVersion')::uuid;
  submitted_key uuid := (p_input->>'idempotencyKey')::uuid;
  writing boolean := p_operation in ('create_draft', 'update_draft');
  after_id uuid := (p_input->'cursor'->>'id')::uuid;
  after_time timestamptz := (p_input->'cursor'->>'createdAt')::timestamptz;
  new_title text;
  new_body text;
  fingerprint bytea;
  items jsonb;
begin
  if writing then
    -- Serialize writes and revocation for a connection, without locking for reads.
    select c.* into connection from private.agent_connections c
    where c.id = p_connection and c.token_hash = p_hash for update;
  else
    select c.* into connection from private.agent_connections c
    where c.id = p_connection and c.token_hash = p_hash;
  end if;
  if connection.id is null or connection.revoked_at is not null or connection.expires_at <= clock_timestamp() then
    return jsonb_build_object('code', 'unauthorized');
  end if;

  if p_operation = 'list_widgets' then
    select coalesce(jsonb_agg(to_jsonb(item) order by item.id), '[]'::jsonb) into items
    from (
      select w.id, private.clip_public_widget_text(w.name, 512) as name,
        w.type, w.status, connection.can_draft and w.type in ('announcement', 'blog', 'faq') as "canDraft"
      from private.agent_widgets g join public.widgets w on w.id = g.widget_id
      where g.connection_id = connection.id and w.owner_id = connection.owner_id
        and w.deleted_at is null and w.status <> 'archived'
        and (after_id is null or w.id > after_id)
        and position(lower(coalesce(p_input->>'name', '')) in lower(w.name)) > 0
      order by w.id limit 11
    ) item;
    return jsonb_build_object('items', items);
  end if;

  select w.* into widget from private.agent_widgets g join public.widgets w on w.id = g.widget_id
  where g.connection_id = connection.id and w.id = target_widget and w.owner_id = connection.owner_id
    and w.deleted_at is null and w.status <> 'archived';
  if widget.id is null then return jsonb_build_object('code', 'unavailable'); end if;

  if p_operation = 'get_embed' then
    return jsonb_build_object('widgetId', widget.id, 'status', widget.status);
  end if;
  if widget.type not in ('announcement', 'blog', 'faq') then
    return jsonb_build_object('code', 'unsupported_widget');
  end if;

  if p_operation = 'list_entries' then
    select coalesce(jsonb_agg(private.agent_entry_result(item.entry, true)
      order by (item.entry).created_at desc, (item.entry).id desc), '[]'::jsonb) into items
    from (
      select a as entry from public.announcements a where a.widget_id = widget.id
        and private.agent_entry_visible(a, widget.status = 'active', connection.id)
        and (after_time is null or (a.created_at, a.id) < (after_time, after_id))
      order by a.created_at desc, a.id desc limit 11
    ) item;
    return jsonb_build_object('items', items);
  end if;

  if p_operation = 'get_entry' then
    select a.* into entry from public.announcements a
    where a.id = target_entry and a.widget_id = widget.id
      and private.agent_entry_visible(a, widget.status = 'active', connection.id);
    if entry.id is null then return jsonb_build_object('code', 'unavailable'); end if;
    return private.agent_entry_result(entry, false);
  end if;

  if not writing then return jsonb_build_object('code', 'unsupported_operation'); end if;
  if not connection.can_draft then return jsonb_build_object('code', 'read_only'); end if;
  if p_operation = 'update_draft' then
    -- Human edits acquire the entry before the widget revision update; use the same order.
    select a.* into entry from public.announcements a
    where a.id = target_entry and a.widget_id = widget.id and a.agent_connection_id = connection.id
    for no key update;
    if entry.id is null then return jsonb_build_object('code', 'unavailable'); end if;
    if entry.published or entry.starts_at is not null or entry.ends_at is not null
      or entry.agent_revision is distinct from revision then
      return jsonb_build_object('code', 'conflict');
    end if;
  end if;

  -- Serialize with transfer and deletion. Re-read the grant after the lock to catch transfer-back.
  perform w.id from public.widgets w where w.id = target_widget and w.owner_id = connection.owner_id
    and w.deleted_at is null and w.status <> 'archived' for no key update;
  if not found or not exists (
    select 1 from private.agent_widgets g where g.connection_id = connection.id and g.widget_id = target_widget
  ) then return jsonb_build_object('code', 'unavailable'); end if;

  new_title := coalesce(p_input->>'title', entry.title);
  new_body := coalesce(p_input->>'body', entry.content);
  if new_title is null or new_title !~ '[^[:space:]]' or new_body is null or new_body !~ '[^[:space:]]' or
    octet_length(to_jsonb(new_title)::text) > 2048 or
    octet_length(to_jsonb(new_title)::text) + octet_length(to_jsonb(new_body)::text) > 8064 then
    return jsonb_build_object('code', 'invalid_content');
  end if;

  if p_operation = 'update_draft' then
    update public.announcements set title = new_title, content = new_body, updated_at = now()
    where id = entry.id returning * into entry;
    return private.agent_entry_result(entry, false);
  end if;

  if submitted_key is null then return jsonb_build_object('code', 'invalid_input'); end if;
  fingerprint := sha256(convert_to(jsonb_build_array(widget.id, new_title, new_body)::text, 'UTF8'));
  select r.* into receipt from private.agent_draft_requests r
    where r.connection_id = connection.id and r.request_id = submitted_key;
  if found then
    if receipt.fingerprint <> fingerprint then return jsonb_build_object('code', 'conflict'); end if;
    select a.* into entry from public.announcements a where a.id = receipt.entry_id and a.widget_id = widget.id;
    if entry.id is null then return jsonb_build_object('code', 'unavailable'); end if;
    return jsonb_build_object('id', entry.id, 'widgetId', entry.widget_id, 'version', entry.agent_revision,
      'state', case when entry.published then 'published' else 'draft' end, 'replayed', true);
  end if;

  if (select count(*) from private.agent_draft_requests r where r.connection_id = connection.id) >= 100 then
    return jsonb_build_object('code', 'draft_limit');
  end if;
  insert into public.announcements (
    widget_id, title, content, published, agent_connection_id, agent_connection_name, agent_revision
  ) values (widget.id, new_title, new_body, false, connection.id, connection.name, gen_random_uuid())
  returning * into entry;
  insert into private.agent_draft_requests values (connection.id, submitted_key, entry.id, fingerprint);
  return private.agent_entry_result(entry, false);
end;
$$;
revoke all on function public.run_agent_mcp_tool(uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.run_agent_mcp_tool(uuid, text, text, jsonb) to service_role;

notify pgrst, 'reload schema';
commit;
