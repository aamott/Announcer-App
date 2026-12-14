begin;
set local lock_timeout = '5s';

alter type public.widget_type add value 'blog';
alter type public.widget_type add value 'faq';

alter policy announcements_insert_announcement_widget on public.announcements with check (
  exists (
    select 1 from public.widgets w
    where w.id = widget_id and w.type::text in ('announcement', 'blog', 'faq')
  )
);
alter policy announcements_insert_announcement_widget on public.announcements
  rename to feed_entries_insert_feed_widget;

-- Blog posts and FAQ answers are read in full inside the embed. Reject entries
-- exceeding the existing public text budget instead of clipping those bodies.
create function private.enforce_full_feed_text_budget()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if octet_length(to_jsonb(new.title)::text) + octet_length(to_jsonb(new.content)::text) > 8064
    and exists (
      select 1 from public.widgets w where w.id = new.widget_id and w.type::text in ('blog', 'faq')
    ) then
    raise check_violation using message = 'Shorten the title or body so the full text fits in the widget.';
  end if;
  return new;
end;
$$;
revoke all on function private.enforce_full_feed_text_budget() from public, anon, authenticated;

create trigger enforce_full_feed_text_budget
  before insert or update of title, content on public.announcements
  for each row execute function private.enforce_full_feed_text_budget();

notify pgrst, 'reload schema';
commit;
