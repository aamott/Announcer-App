begin;

-- One management RPC, with the same authorization and content projection as
-- the existing MCP and serving paths. The service role owns all invocation.
create function public.get_agent_widget_design_preview(
  p_connection uuid,
  p_hash text,
  p_widget_id uuid,
  p_public_content boolean default false
)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  access_result jsonb;
  widget public.widgets;
  design jsonb;
  entries jsonb;
begin
  access_result := public.run_agent_mcp_tool(
    p_connection, p_hash, 'get_embed', jsonb_build_object('widgetId', p_widget_id)
  );
  if access_result ? 'code' then return access_result; end if;

  select w.* into widget from public.widgets w
  join private.agent_connections c on c.id = p_connection and c.owner_id = w.owner_id
  join private.agent_widgets g on g.connection_id = c.id and g.widget_id = w.id
  where w.id = p_widget_id and w.deleted_at is null and w.status <> 'archived';
  if widget.id is null then return jsonb_build_object('code', 'unavailable'); end if;

  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into design
  from jsonb_each(widget.config)
  where key in ('themeId', 'tokens', 'customCss', 'maxItems', 'layout', 'includeUpTo',
    'visibleAtOnce', 'autoRotate', 'autoRotateSeconds')
    or (key = 'callout' and p_public_content and widget.status = 'active' and widget.type = 'callout');

  if octet_length(design::text) > 49152 then
    return jsonb_build_object('code', 'design_too_large');
  end if;

  if p_public_content and widget.status = 'active' and widget.type <> 'callout' then
    select coalesce(jsonb_agg(jsonb_build_object('title', a.title, 'content', a.content)
      order by a.ordinality), '[]'::jsonb) into entries
    from public.list_widget_public_announcements(widget.id, 25, now()) with ordinality a;
  end if;

  return jsonb_build_object('widgetId', widget.id, 'widgetType', widget.type,
    'config', design, 'entries', coalesce(entries, '[]'::jsonb));
end;
$$;
revoke all on function public.get_agent_widget_design_preview(uuid, text, uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.get_agent_widget_design_preview(uuid, text, uuid, boolean)
  to service_role;

notify pgrst, 'reload schema';
commit;
