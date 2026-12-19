begin;
set local lock_timeout = '5s';

-- Read authorization, grants, widget state and entries from one statement snapshot.
create function private.read_agent_mcp_tool(
  p_connection uuid, p_hash text, p_operation text, p_input jsonb
)
returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  connection private.agent_connections;
  widget public.widgets;
  entry public.announcements;
  target_widget uuid := (p_input->>'widgetId')::uuid;
  target_entry uuid := (p_input->>'entryId')::uuid;
  after_id uuid := (p_input->'cursor'->>'id')::uuid;
  after_time timestamptz := (p_input->'cursor'->>'createdAt')::timestamptz;
  items jsonb;
begin
  select c.* into connection from private.agent_connections c
  where c.id = p_connection and c.token_hash = p_hash;
  if connection.id is null or connection.revoked_at is not null or connection.expires_at <= statement_timestamp() then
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

  return jsonb_build_object('code', 'unsupported_operation');
end;
$$;
revoke all on function private.read_agent_mcp_tool(uuid, text, text, jsonb)
  from public, anon, authenticated, service_role;

-- The public gateway retains the same contract and privileges. Draft writes
-- still lock the connection, then recheck widget authorization under a widget lock.
create or replace function public.run_agent_mcp_tool(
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
  new_title text;
  new_body text;
  fingerprint bytea;
begin
  if p_operation is null or p_operation not in ('create_draft', 'update_draft') then
    return private.read_agent_mcp_tool(p_connection, p_hash, p_operation, p_input);
  end if;

  select c.* into connection from private.agent_connections c
  where c.id = p_connection and c.token_hash = p_hash for update;
  if connection.id is null or connection.revoked_at is not null or connection.expires_at <= clock_timestamp() then
    return jsonb_build_object('code', 'unauthorized');
  end if;

  select w.* into widget from private.agent_widgets g join public.widgets w on w.id = g.widget_id
  where g.connection_id = connection.id and w.id = target_widget and w.owner_id = connection.owner_id
    and w.deleted_at is null and w.status <> 'archived';
  if widget.id is null then return jsonb_build_object('code', 'unavailable'); end if;

  if widget.type not in ('announcement', 'blog', 'faq') then
    return jsonb_build_object('code', 'unsupported_widget');
  end if;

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

notify pgrst, 'reload schema';
commit;
