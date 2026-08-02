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

## Audit logs

Immutable. Track: role changes, ownership transfers, billing actions, widget changes.
No update/delete RLS policy.

## Phase 2 (reserved)

scheduled_publications, blog_posts

## Phase 3 (reserved)

realtime_presence, collaborative_sessions

## Types parity

Domain types in `packages/types` must match schema. See migrations as source of truth.

## Required tests

RLS allow/deny per role (integration).
