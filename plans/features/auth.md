# Auth & Permissions

## Authentication

Supported: email/password, Google SSO. Email verification intended but **not yet enforced server-side** — enforcement point unspecified (gap).

Provider: Supabase Auth. Turnstile on signup/login/reset (`features/security.md`).

## Roles

**Viewer** — view widget data and analytics; cannot modify.

**Announcement Manager** — create/edit/delete announcements; cannot modify widget config.

**Editor** — modify widget config and announcements; cannot manage billing or transfer ownership.

**Owner** — all actions, billing, collaborators, ownership transfer, and lifecycle transitions (publish/unpublish/archive/restore/delete). Lifecycle writes are owner-only even though editors may change configuration and content.

## Ownership rules

Exactly one Owner per widget. Transfer requires confirmation; prior Owner → Editor.

## Collaboration limits

| Tier     | Collaborators (Owner excluded) |
| -------- | ------------------------------ |
| Free     | 1                              |
| Standard | 5                              |
| Premium  | Unlimited                      |

## Sharing

Permissions via invitation; accepted before active. Soft-deleted widget tombstones are immutable to customer sharing/ownership operations: collaborator listing, invites, role changes, removals, invite acceptance, and ownership transfer all fail with 409 before mutation or notification. Dashboard role discovery suppresses stale collaborator roles for tombstoned widgets using the same bounded account-level collaborator query (no per-widget fanout) and continues to fail closed on errors.

## Audit log (immutable)

Record: collaborator added/removed, ownership transferred, role changed, widget shared, billing actions, widget changes (full list: `features/database.md`).

Implementation: `packages/permissions`, RLS policies, dashboard PermissionGate. Dashboard widget roles are server-derived per widget, loaded account-wide in bounded batched queries, shared across providers, cached/in-flight deduplicated, and invalidated after membership or widget collection changes. Widget-scoped authorization UI fails closed while loading, missing, errored, or outside a widget scope.

## Required tests

Unit tests for every role × action; ownership transfer; collaborator-limit edge cases.
