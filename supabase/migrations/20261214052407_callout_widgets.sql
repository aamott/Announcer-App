begin;
set local lock_timeout = '5s';

alter type public.widget_type add value 'callout';

-- Bound the inline payload even when an owner or widget editor writes config
-- directly. The worker and renderer validate the URL with the URL parser.
alter table public.widgets add constraint widgets_callout_content check (
  type::text <> 'callout' or not (config ? 'callout') or (
    jsonb_typeof(config -> 'callout') = 'object'
    and jsonb_typeof(config #> '{callout,heading}') = 'string'
    and length(config #>> '{callout,heading}') <= 120
    and jsonb_typeof(config #> '{callout,body}') = 'string'
    and length(config #>> '{callout,body}') <= 1000
    and jsonb_typeof(config #> '{callout,linkLabel}') = 'string'
    and length(config #>> '{callout,linkLabel}') <= 80
    and jsonb_typeof(config #> '{callout,linkUrl}') = 'string'
    and length(config #>> '{callout,linkUrl}') <= 2048
    and (
      ((config #>> '{callout,linkUrl}') = '' and (config #>> '{callout,linkLabel}') = '')
      or ((config #>> '{callout,linkUrl}') ~* '^https?://[^[:space:]/?#]+'
          and btrim(config #>> '{callout,linkLabel}') <> '')
    )
  ) is true
);

-- A content editor can replace a Callout without gaining config write access.
-- Patch the current row atomically so simultaneous design/domain edits survive.
create function public.save_widget_callout(p_widget_id uuid, p_actor uuid, p_content jsonb)
returns jsonb
language sql
set search_path = ''
as $$
  update public.widgets as w
  set config = jsonb_set(w.config, '{callout}', p_content), updated_at = now()
  where w.id = p_widget_id
    and w.type::text = 'callout'
    and w.deleted_at is null
    and (w.owner_id = p_actor or exists (
      select 1 from public.widget_collaborators c
      where c.widget_id = w.id and c.user_id = p_actor and c.accepted
        and c.role in ('editor', 'announcement_manager')
    ))
  returning jsonb_build_object('config', w.config, 'updatedAt', w.updated_at);
$$;
revoke all on function public.save_widget_callout(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_widget_callout(uuid, uuid, jsonb) to service_role;

create policy announcements_insert_announcement_widget on public.announcements
  as restrictive for insert to authenticated with check (
    exists (select 1 from public.widgets w where w.id = widget_id and w.type = 'announcement')
  );

notify pgrst, 'reload schema';
commit;
