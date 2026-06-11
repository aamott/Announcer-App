-- AnnounceIt Phase 1 schema.
-- Source of truth: plan docs/11_DATABASE_SCHEMA.md, 02_AUTH_AND_PERMISSIONS.MD,
-- 04_BILLING_AND_PAYG.MD.
--
-- Authorization is enforced server-side via Row Level Security (RLS). The shared
-- permission matrix in @announceit/permissions mirrors these rules; the client is
-- never trusted as the source of truth.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type widget_role as enum ('owner', 'editor', 'announcement_manager', 'viewer');
create type subscription_tier as enum ('free', 'standard', 'premium');
create type subscription_status as enum ('active', 'past_due', 'canceled', 'incomplete');
create type widget_type as enum ('announcement'); -- extended in Phase 2+
create type audit_action as enum (
  'collaborator.added',
  'collaborator.removed',
  'ownership.transferred',
  'role.changed',
  'widget.shared',
  'billing.action',
  'widget.changed'
);
create type notification_channel as enum ('email', 'dashboard');
create type notification_status as enum ('pending', 'sent', 'failed');

-- ---------------------------------------------------------------------------
-- users (profile data; auth lives in auth.users via Supabase Auth)
-- ---------------------------------------------------------------------------
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  display_name text,
  email_verified boolean not null default false,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- widgets
-- ---------------------------------------------------------------------------
create table public.widgets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users (id) on delete cascade,
  type widget_type not null default 'announcement',
  name text not null,
  -- Typed WidgetConfig contract (see @announceit/types). Customizer UI deferred;
  -- the runtime already reads theme_id + custom_css.
  config jsonb not null default jsonb_build_object(
    'themeId', 'default',
    'tokens', '{}'::jsonb,
    'customCss', null,
    'customHtml', null
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index widgets_owner_id_idx on public.widgets (owner_id);

-- ---------------------------------------------------------------------------
-- widget_collaborators
-- The owner is represented by widgets.owner_id; rows here are non-owner members,
-- plus optionally an explicit 'owner' row is avoided to keep a single source.
-- ---------------------------------------------------------------------------
create table public.widget_collaborators (
  id uuid primary key default gen_random_uuid(),
  widget_id uuid not null references public.widgets (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  role widget_role not null,
  accepted boolean not null default false,
  invited_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique (widget_id, user_id)
);
create index widget_collaborators_widget_idx on public.widget_collaborators (widget_id);
create index widget_collaborators_user_idx on public.widget_collaborators (user_id);

-- ---------------------------------------------------------------------------
-- announcements
-- ---------------------------------------------------------------------------
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  widget_id uuid not null references public.widgets (id) on delete cascade,
  title text not null,
  content text not null,
  published boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index announcements_widget_idx on public.announcements (widget_id);

-- ---------------------------------------------------------------------------
-- subscriptions (mirror of Stripe; Stripe is source of truth)
-- ---------------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  tier subscription_tier not null default 'free',
  status subscription_status not null default 'active',
  stripe_subscription_id text unique,
  payg_enabled boolean not null default false,
  spending_cap_cents integer,
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz not null default (now() + interval '30 days'),
  unique (user_id)
);

-- ---------------------------------------------------------------------------
-- usage_events (informational analytics + billing reporting input)
-- ---------------------------------------------------------------------------
create table public.usage_events (
  id uuid primary key default gen_random_uuid(),
  widget_id uuid not null references public.widgets (id) on delete cascade,
  occurred_at timestamptz not null default now(),
  view_count integer not null default 1,
  billing_reported boolean not null default false
);
create index usage_events_widget_time_idx on public.usage_events (widget_id, occurred_at);

-- ---------------------------------------------------------------------------
-- audit_logs (IMMUTABLE - no update/delete policies are granted)
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  widget_id uuid references public.widgets (id) on delete set null,
  actor_user_id uuid not null references public.users (id) on delete cascade,
  action audit_action not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_widget_idx on public.audit_logs (widget_id);

-- ---------------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  channel notification_channel not null,
  kind text not null,
  status notification_status not null default 'pending',
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index notifications_user_idx on public.notifications (user_id);

-- ===========================================================================
-- Phase 2 (reserved, intentionally not created in Phase 1):
--   scheduled_publications, blog_posts
-- Phase 3 (reserved):
--   realtime_presence, collaborative_sessions
-- ===========================================================================
