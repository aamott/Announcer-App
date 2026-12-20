begin;
set local lock_timeout = '5s';

-- Use the existing agent draft version for every announcement edit. Existing
-- NULL versions acquire a value on their next update, without a backfill.
alter table public.announcements alter column agent_revision set default gen_random_uuid();

drop trigger advance_agent_draft_revision on public.announcements;
create trigger advance_agent_draft_revision before update on public.announcements
  for each row execute function private.advance_agent_draft_revision();

notify pgrst, 'reload schema';
commit;
