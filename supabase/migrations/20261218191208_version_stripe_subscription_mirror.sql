begin;
set local lock_timeout = '5s';

alter table public.subscriptions add column mirror_revision bigint not null default 0;

create function private.advance_subscription_mirror_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.mirror_revision := old.mirror_revision + 1;
  return new;
end;
$$;
revoke all on function private.advance_subscription_mirror_revision()
  from public, anon, authenticated;

create trigger advance_subscription_mirror_revision
  before update on public.subscriptions
  for each row execute function private.advance_subscription_mirror_revision();

notify pgrst, 'reload schema';
commit;
