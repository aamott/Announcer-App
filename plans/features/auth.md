# Auth & Permissions

## Authentication

Supported: email/password, Google SSO. Email verification intended but **not yet enforced server-side** — enforcement point unspecified (gap).

Provider: Supabase Auth. Turnstile on signup/login/reset (`features/security.md`).

## Roles

**Viewer** — view widget data and analytics; cannot modify.

**Announcement Manager** — create/edit/delete announcements; cannot modify widget config.

**Editor** — modify widget config and announcements; cannot manage billing or transfer ownership.

**Owner** — all actions, billing, collaborators, ownership transfer.

## Ownership rules

Exactly one Owner per widget. Transfer requires confirmation; prior Owner → Editor.

## Collaboration limits

| Tier     | Collaborators (Owner excluded) |
| -------- | ------------------------------ |
| Free     | 1                              |
| Standard | 5                              |
| Premium  | Unlimited                      |

## Sharing

Permissions via invitation; accepted before active.

## Audit log (immutable)

Record: collaborator added/removed, ownership transferred, role changed, widget shared, billing actions, widget changes (full list: `features/database.md`).

Implementation: `packages/permissions`, RLS policies, dashboard PermissionGate.

## Required tests

Unit tests for every role × action; ownership transfer; collaborator-limit edge cases.
