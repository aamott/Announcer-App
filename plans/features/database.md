# Database Schema

Technology: Supabase PostgreSQL. Migrations: `supabase/migrations/`.

## Core tables

users, widgets, widget_collaborators, announcements, subscriptions, usage_events,
audit_logs, notifications

## Widgets

Each widget: one Owner, many collaborators, many announcements.

## Collaborators

Roles: owner, editor, announcement_manager, viewer

## Usage events

Store: widget ID, timestamp, view count, billing status. Used for analytics,
billing reporting, auditing. **Stripe remains billing source of truth.**

## Browser write surface (invariant)

Direct browser/PostgREST writes are limited to `users.display_name` and
`widgets.{name, config, updated_at}`. **All other mutations go through the API
worker with the service role.** Enforced by column-level grants, not just RLS —
see migration `0007`. Any new table/column must decide its write surface explicitly;
default to service-role-only.

## Audit logs

Immutable. No update/delete RLS policy; inserts service-role only (clients must
not be able to forge entries). Track: collaborator added/removed, role changes,
ownership transfers, widget shared, billing actions, widget changes.

## Phase 2 (reserved)

scheduled_publications, blog_posts

## Phase 3 (reserved)

realtime_presence, collaborative_sessions

## Types parity

Domain types in `packages/types` must match schema. See migrations as source of truth.

## Required tests

RLS allow/deny per role (integration).
