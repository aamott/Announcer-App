-- WP-06 (Auth & onboarding): provision a profile + default subscription for every
-- new Supabase Auth user, and keep the profile's verification flag in sync.
--
-- Why a trigger: public.users / public.subscriptions have RLS with NO insert
-- policy (see 0002_rls.sql), so the browser client cannot create these rows on
-- first login. A SECURITY DEFINER trigger on auth.users performs the insert with
-- elevated rights for BOTH email/password and Google SSO sign-ups, which is the
-- canonical Supabase pattern and mirrors what scripts/seed-test-data.mjs does by
-- hand. Self-service INSERT policies are also added so the dashboard's defensive
-- `ensureProfile()` fallback can self-heal a missing row without the service role.

-- ---------------------------------------------------------------------------
-- Provision profile + free subscription when an auth user is created.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Profile row. display_name is taken from common OAuth/email metadata keys.
  insert into public.users (id, email, display_name, email_verified)
  values (
    new.id,
    new.email,
    coalesce(
      new.raw_user_meta_data ->> 'display_name',
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name'
    ),
    new.email_confirmed_at is not null
  )
  on conflict (id) do nothing;

  -- Default free subscription (Stripe remains the source of truth; this is the
  -- baseline row the billing UI/reconciler updates later).
  insert into public.subscriptions (user_id, tier, status)
  values (new.id, 'free', 'active')
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Keep public.users.email_verified in lockstep with auth verification state.
-- Fires when email_confirmed_at transitions (i.e. the user verifies their email).
-- ---------------------------------------------------------------------------
create or replace function public.handle_user_email_confirmed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email_confirmed_at is distinct from old.email_confirmed_at then
    update public.users
      set email_verified = new.email_confirmed_at is not null
      where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_confirmed on auth.users;
create trigger on_auth_user_email_confirmed
  after update of email_confirmed_at on auth.users
  for each row
  execute function public.handle_user_email_confirmed();

-- ---------------------------------------------------------------------------
-- Self-service INSERT policies (defensive fallback for the client `ensureProfile`).
-- A user may only create rows keyed to their own auth uid; RLS still blocks any
-- cross-tenant insert. The trigger above is the primary mechanism.
-- ---------------------------------------------------------------------------
create policy users_insert_self on public.users
  for insert with check (id = auth.uid());

create policy subscriptions_insert_self on public.subscriptions
  for insert with check (user_id = auth.uid());
