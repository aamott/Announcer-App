# Supabase Database & Migrations (`supabase`)

## Scope / Purpose

Database schema migrations, Row Level Security (RLS) policies, database triggers, auth provisioning, and local development seed data for Supabase Postgres.

## Verification & Commands

- **Run migrations**: `npm run db:migrate`
- **Verify RLS & immutability**: `npm run db:verify`

## File Map

- `migrations/` - Sequenced SQL migrations (`0001_init`, `0002_rls`, `0003_billing_customer`, `0004_auth_profile_provisioning`, `0005_widget_select_owner_policy`, `0006_widget_config_max_items`, `0007_rls_hardening`).
- `seed.sql` - Idempotent local seed data (demo users, subscriptions, widgets, collaborators, announcements).

Keep this AGENTS.md updated when adding or refactoring files in this directory.
