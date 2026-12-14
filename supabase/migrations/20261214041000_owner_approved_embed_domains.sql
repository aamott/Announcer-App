begin;

-- Widget editors retain config writes. Only the owner can move the allowlist
-- that protects the account's included and PAYG views.
create function private.guard_widget_embed_domains()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_domains jsonb := new.config -> 'allowedDomains';
begin
  if tg_op = 'UPDATE' then
    if v_domains is not distinct from (old.config -> 'allowedDomains') then return new; end if;
    if current_user in ('authenticated', 'anon') and auth.uid() is distinct from old.owner_id then
      raise insufficient_privilege using message = 'Only the widget owner can change approved websites.';
    end if;
  end if;
  if v_domains is null then return new; end if;
  if jsonb_typeof(v_domains) <> 'array' then
    raise check_violation using message = 'Approved websites must be a list of exact domains.';
  end if;
  if jsonb_array_length(v_domains) > 20 or exists (
    select 1 from jsonb_array_elements(v_domains) as e(domain)
    where jsonb_typeof(e.domain) <> 'string'
      or length(e.domain #>> '{}') > 253
      or (e.domain #>> '{}') !~ '^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$'
  ) then
    raise check_violation using message = 'Enter up to 20 valid approved domains.';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_widget_embed_domains() from public, anon, authenticated;

create trigger guard_widget_embed_domains before insert or update of config on public.widgets
  for each row execute function private.guard_widget_embed_domains();

commit;
