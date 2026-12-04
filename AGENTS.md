# AGENTS.md

## Product

AnnounceIt is a TypeScript monorepo for embeddable content widgets. Phase 1 validates
the platform with the Announcement Widget: update your website from your phone without
touching your website.

## Read order

1. **architecture.md** — end-goal system blueprint, staged activation, invariants
2. **Nearest scoped AGENTS.md** — required when working inside an app/package that has one
3. **OPEN_ITEMS.md** — active tasks, blockers, in-flight detail (if any)
4. **plans/README.md** — spec vs work-item layers, naming rules, plan references
5. The status-named story for your task + only the `plans/features/` specs it touches
6. **DEPLOYMENT.md** — when changing deploy units, env vars, secrets, or production config

Do not change this file without explicit user direction. Exception: keep the File Map
accurate when making structural changes.

## File Map

```
/
├── apps/
│   ├── admin/            # Internal Operator SPA (key: src/lookup/LookupPanel.tsx)
│   ├── api/              # Central API Worker (key: src/router.ts, src/billing.ts)
│   ├── dashboard/        # Customer SPA (key: src/routing/routes.tsx, src/widgets/designer/)
│   └── widget-runtime/   # Edge Embed Worker (key: src/embed.ts, src/fraud.ts)
├── packages/
│   ├── api-client/       # Shared API SDK (key: src/client.ts)
│   ├── billing/          # Billing decisions + Stripe wrapper (key: src/stripe.ts, src/harness.ts)
│   ├── email/            # Resend Pipeline (key: src/orchestrator.ts, src/templates/)
│   ├── permissions/      # Universal RBAC (key: src/matrix.ts)
│   ├── types/            # TypeScript Models (key: src/models.ts, src/roles.ts)
│   └── ui/               # Components + design tokens (key: src/styles/tailwind-theme.css)
├── supabase/
│   ├── migrations/       # SQL Migrations (sequenced, additive)
│   └── seed.sql          # Local dev seed data
├── scripts/              # Automation + validation (db-migrate.mjs, lint-docs-links.mjs)
├── e2e/                  # Playwright Specs (*.spec.ts, fixtures/auth.fixture.ts)
├── plans/                # Living specs (features/) + status-named work items
├── AGENTS.md             # This file (agent entry point)
├── architecture.md       # End-goal system blueprint & invariants
├── DEPLOYMENT.md         # Deployment configs & env var definitions
├── OPEN_ITEMS.md         # Active tasks, blockers, & in-flight details
└── package.json          # Workspace root dependencies & scripts
```

## Core architecture

- `architecture.md` describes the end goal with staged activation. A dormant but
  designed-in subsystem is not the same as an accidental missing feature.
- `apps/api` owns privileged server-side mutations. Browser/PostgREST writes are
  deliberately narrow; enforce authorization server-side through the API worker and RLS.
- `apps/widget-runtime` is public edge code: validate everything, minimize trust,
  protect billable-view recording, and optimize embed performance.
- Shared contracts belong in `packages/types`; reusable logic belongs in packages rather
  than being copied between apps.
- Stripe is the billing source of truth. Supabase usage data supports reporting,
  analytics, and auditing, but never overrides Stripe billing state.
- The multi-widget shell is load-bearing end-state architecture. New work should still
  avoid speculative generality until a second real consumer exists.

## Quality & conventions

- TypeScript strict, fully typed, modular, testable. Avoid `any`; use precise types or
  `unknown` with narrowing.
- Compact, maintainable code. Prefer small focused modules; treat files approaching 500
  lines as refactor candidates and avoid exceeding 800 lines unless generated or justified.
- Fail loudly at appropriate boundaries; return typed results rather than silently
  swallowing errors.
- Accessible, mobile-first, reusable UI. Detailed styling rules are in **UI & styling**.
- Validate inputs; enforce authorization server-side (RLS + API/worker).
- Search for existing implementations before adding new systems.

## UI & styling

- Tailwind utilities are the default for React UI. CSS modules and component-owned
  handwritten CSS are prohibited; shared foundation CSS lives only in `packages/ui/src/styles/`.
- Never use `style` props or inline CSS. Use semantic token utilities, component
  variants, `cn`, and `cva` rather than raw palette utilities or one-off values.
- The default Tailwind color palette is intentionally disabled. Add semantic tokens in
  `packages/ui/src/styles/tailwind-theme.css` when a value is a real design-system concept.
- Treat long, repeated, or variant-heavy class clusters as refactor candidates. Extract
  meaningful product concepts only; do not create utility-only wrappers.
- Design changes should filter through tokens/variants and refactor affected patterns,
  not layer another local approximation on top.
- Static enforcement comes from `eslint-plugin-better-tailwindcss`: ordering, wrapping,
  duplicates, conflicts, unknown classes, arbitrary values/variants, and important
  modifiers are errors.

## Development & verification

Common commands (see root `package.json` for the current list):

```bash
npm install
npm run dev:dashboard  # customer SPA
npm run dev:api        # API worker
npm run dev:worker     # widget runtime worker
npm run dev:admin      # operator SPA
```

Most integration verification requires `.env`, hosted Supabase, and often Stripe test mode.
Do not commit secrets or use production credentials for local verification.

**Always run before declaring done:**

```bash
npm run verify
```

`npm run verify` checks formatting, ESLint/docs links, TypeScript, and unit tests.
`npm run lint` includes ESLint and `scripts/lint-docs-links.mjs`, which validates
markdown links, repo-rooted paths, and stable plan references.

**Integration verify scripts:**

| Script                       | When to run                                         |
| ---------------------------- | --------------------------------------------------- |
| `npm run verify:auth`        | Auth, widgets, announcements, dashboard integration |
| `npm run verify:content`     | Announcement CRUD paths                             |
| `npm run verify:email`       | Email/notification pipeline                         |
| `npm run verify:payg`        | Billing logic + usage → Stripe charge chain         |
| `npm run verify:billing-api` | API billing routes + Stripe subscription            |
| `npm run verify:billing-e2e` | Billing harness critical paths 7–10                 |
| `npm run verify:worker`      | Widget runtime + billable view recording            |
| `npm run test:e2e`           | Playwright browser specs (dev servers + Supabase)   |

See `plans/features/testing.md` for the 10 critical paths.

## Plans

Full rules: `plans/README.md` and the `plan-management` skill. Summary:

- **Specs** (`plans/features/*.md`) — evergreen documentation of what the system _is_.
  Updating them is part of every story's acceptance.
- **Work items** — ephemeral, status-named (`pending`, `active`, `blocked`, `complete`);
  filenames are the status. There is no separate status document.
- Rename the file in the same commit as the status change. Keep filename status and
  reality in agreement.
- Refer to work items by stable slug in `plan:<work-item-slug>` form, never by
  statusful filename.
- Keep work items concise and executable. Link to authoritative specs instead of
  duplicating them; avoid long worklogs.
- Reviewer deletes completed items after review. Add review action items as stories
  unless immediately fixable.

## Documentation duties

| File                   | Max lines | When to update                                         |
| ---------------------- | --------- | ------------------------------------------------------ |
| architecture.md        | 200       | Architecture changes                                   |
| OPEN_ITEMS.md          | ~150      | Active work only; keep lean                            |
| plans/features/\*      | 100       | Living specs — update when behavior changes            |
| plans work items       | 120       | Epics/stories/tasks (status-named)                     |
| scoped AGENTS.md files | ~100      | Commands, scope, or file map changes in that directory |

**OPEN_ITEMS hygiene:** Resolved items are deleted outright — the spec layer
(`plans/features/`) is the permanent record. Active section → full task detail.
Backlog → title, one-line context, plan reference — promote to Active before adding checklists.

## Terminology

- **Billable view:** a payload request that reaches the widget runtime and is served,
  subject to the caching and fraud rules in `plans/features/billing.md`.
- **Restricted state:** the widget state entered at the spending/view cap; enforcement
  is deliberately best-effort and fails open when billing data cannot be loaded.
- **Operator:** an internal AnnounceIt administrator using the admin app.
- **Widget instance:** one customer-configured embeddable unit with its own content,
  collaborators, settings, and usage.
