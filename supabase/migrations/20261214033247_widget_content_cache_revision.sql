begin;
set local lock_timeout = '5s';

alter table public.widgets add column content_revision uuid not null default gen_random_uuid();

create function private.revise_widget_config()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.content_revision := gen_random_uuid();
  return new;
end;
$$;
revoke all on function private.revise_widget_config() from public, anon, authenticated;
create trigger revise_widget_config
  before update of config on public.widgets
  for each row when (old.config is distinct from new.config)
  execute function private.revise_widget_config();

-- Announcement writers can change the revision of the affected feed without
-- gaining permission to update any widget settings.
create function private.revise_widget_announcements()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.widgets set content_revision = gen_random_uuid() where id = new.widget_id;
  elsif tg_op = 'DELETE' then
    update public.widgets set content_revision = gen_random_uuid() where id = old.widget_id;
  else
    update public.widgets set content_revision = gen_random_uuid()
    where id in (new.widget_id, old.widget_id);
  end if;
  return null;
end;
$$;
revoke all on function private.revise_widget_announcements() from public, anon, authenticated;
create trigger revise_widget_announcements
  after insert or update or delete on public.announcements
  for each row execute function private.revise_widget_announcements();

create index announcements_widget_future_start_idx
  on public.announcements (widget_id, starts_at) where published and starts_at is not null;
create index announcements_widget_future_end_idx
  on public.announcements (widget_id, ends_at) where published and ends_at is not null;

create function public.next_widget_content_transition(p_widget_id uuid, p_after timestamptz)
returns timestamptz
language sql
stable
strict
set search_path = ''
as $$
  select least(
    (select starts_at from public.announcements
      where widget_id = p_widget_id and published and starts_at > p_after order by starts_at limit 1),
    (select ends_at from public.announcements
      where widget_id = p_widget_id and published and ends_at > p_after order by ends_at limit 1)
  );
$$;
revoke all on function public.next_widget_content_transition(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.next_widget_content_transition(uuid, timestamptz) to service_role;

-- Keep widget configuration egress within the same public payload budget.
alter table public.widgets add constraint widgets_config_public_size
  check (octet_length(config::text) <= 40960);

-- Clip only the public projection. Binary search preserves whole characters
-- and accounts for JSON escapes, which can cost more bytes than plain text.
create function private.clip_public_widget_text(p_text text, p_max_bytes integer)
returns text
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  first integer := 0;
  last integer := least(char_length(p_text), p_max_bytes);
  middle integer;
  suffix text := '…';
begin
  if octet_length(to_jsonb(p_text)::text) <= p_max_bytes then
    return p_text;
  end if;
  while first < last loop
    middle := (first + last + 1) / 2;
    if octet_length(to_jsonb(left(p_text, middle) || suffix)::text) <= p_max_bytes then
      first := middle;
    else
      last := middle - 1;
    end if;
  end loop;
  return left(p_text, first) || suffix;
end;
$$;
revoke all on function private.clip_public_widget_text(text, integer) from public, anon, authenticated;
grant execute on function private.clip_public_widget_text(text, integer) to service_role;

create function public.list_widget_public_announcements(p_widget_id uuid, p_limit integer, p_at timestamptz)
returns table (id uuid, title text, content text, sort_order integer, starts_at timestamptz, ends_at timestamptz)
language sql
stable
set search_path = ''
as $$
  with eligible as materialized (
    select a.id, a.title, a.content, a.sort_order, a.starts_at, a.ends_at, a.created_at
    from public.announcements a
    where a.widget_id = p_widget_id and a.published
      and (a.starts_at is null or a.starts_at <= p_at)
      and (a.ends_at is null or a.ends_at > p_at)
    order by a.sort_order, a.created_at desc, a.id
    limit case when p_limit > 0 then least(p_limit, 25) else 15 end
  )
  select e.id, public_title.value,
    private.clip_public_widget_text(e.content, 8064 - octet_length(to_jsonb(public_title.value)::text)),
    e.sort_order, e.starts_at, e.ends_at
  from eligible e
  cross join lateral (
    select case when octet_length(to_jsonb(e.title)::text) + octet_length(to_jsonb(e.content)::text) <= 8064
      then e.title else private.clip_public_widget_text(e.title, 1024) end as value
  ) public_title
  order by e.sort_order, e.created_at desc, e.id;
$$;
revoke all on function public.list_widget_public_announcements(uuid, integer, timestamptz)
  from public, anon, authenticated;
grant execute on function public.list_widget_public_announcements(uuid, integer, timestamptz) to service_role;

notify pgrst, 'reload schema';
commit;
