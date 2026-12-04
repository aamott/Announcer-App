# Types Package (`packages/types`)

## Scope / Purpose

Shared TypeScript contracts and domain models standardizing database entities, RBAC roles, billing tiers, API payloads, and runtime configs across the monorepo.

## Commands

- `npm run typecheck`: Run type check validation across workspace

## File Map

- `src/index.ts` - Package entrypoint re-exporting all domain contract types
- `src/models.ts` - Core entities (`User`, `Widget`, `Announcement`) — no Org entity; collaborators are per-widget role grants
- `src/roles.ts` - RBAC roles and permission keys
- `src/tiers.ts` - Billing tier definitions, features, and quotas
- `src/billing.ts` - Stripe payment, portal, and payload types
- `src/admin.ts` - Operator admin panel payload and telemetry types
- `src/collaboration.ts` - Widget collaborator invites, roles, and transfer contracts
- `src/runtime.ts` - Embed runtime configuration and payload models

Keep this AGENTS.md updated when adding or refactoring files in this directory.
