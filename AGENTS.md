# AGENTS.md

## Product
AnnounceIt is a TypeScript monorepo for embeddable content widgets. Phase 1 validates
the platform with the Announcement Widget.
Lets you update your website from your phone without touching your website.

## Read order

1. **architecture.md** — stable system blueprint (apps, packages, invariants)
2. **OPEN_ITEMS.md** — active tasks, blockers, in-flight detail (if any)
3. **plans/README.md** — spec vs work-item layers, naming rules (status lives in filenames)
4. The status-named story for your task + only the `plans/features/` specs it touches
5. **DEPLOYMENT.md** — when changing deploy units, env vars, secrets, or production config

## Code Base Directory Map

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
│   └── ui/               # Components (key: src/styles/tokens.css)
├── supabase/
│   ├── migrations/       # SQL Migrations (sequenced, additive)
│   └── seed.sql          # Local dev seed data
├── scripts/              # Automation (db-migrate.mjs, stripe-setup.mjs)
├── e2e/                  # Playwright Specs (*.spec.ts, fixtures/auth.fixture.ts)
├── plans/                # Specs (features/) + status-named work items (epic/, other_tasks/)
├── AGENTS.md             # This file (AI instructions & rules)
├── architecture.md       # Stable system blueprint & invariants
├── DEPLOYMENT.md         # Deployment configs & env var definitions
├── OPEN_ITEMS.md         # Active tasks, blockers, & in-flight details
└── package.json          # Workspace root dependencies & scripts
```

## Source of truth hierarchy

When documents disagree, prefer (highest first):

1. Code + `supabase/migrations/`
2. `plans/features/*` (living specs)
3. Work items (status-named epics/stories/tasks)
4. `plans/archive/*` (historical reference only — do not implement from archive)

If code and active plans conflict, fix the plan or stop and report. Do not pick silently.

## Non-negotiables

- TypeScript strict, fully typed, modular, testable
- No inline CSS; reusable components; accessible; mobile-first
- Validate inputs; enforce authorization server-side (RLS + API/worker)
- Stripe is billing source of truth — never derive billable usage from dashboard analytics
- Search for existing implementations before adding new systems

## Testing

Major features need unit + integration tests. Billing, PAYG, permissions, quotas,
and ownership transfer need dedicated coverage. E2E for critical paths.

**Always run before declaring done:**

```bash
npm run typecheck && npm run lint && npm run test:run
```

**Integration verify scripts** (require `.env`, hosted Supabase, and often Stripe test mode):

| Script | When to run |
|--------|-------------|
| `npm run verify:auth` | Auth, widgets, announcements, dashboard integration |
| `npm run verify:content` | Announcement CRUD paths |
| `npm run verify:email` | Email/notification pipeline |
| `npm run verify:payg` | Billing logic + usage → Stripe charge chain |
| `npm run verify:billing-api` | API billing routes + Stripe subscription |
| `npm run verify:billing-e2e` | Billing harness critical paths 7–10 |
| `npm run verify:worker` | Widget runtime + billable view recording |
| `npm run test:e2e` | Playwright browser specs (dev servers + Supabase) |

See `plans/features/testing.md` for the 10 critical paths.

## Plans

Full rules: `plans/README.md` and the `plan-management` skill. Summary:

- **Specs** (`plans/features/*.md`) — evergreen, what the system *is*. Updating
  them is part of every story's acceptance.
- **Work items** — ephemeral, status-named; filenames are the status (no STATUS.md).
  Reviewer deletes completed items after review. Add review action items as
  stories unless immediately fixable.

## Documentation duties

| File | Max lines | When to update |
|------|-----------|----------------|
| architecture.md | 200 | Architecture changes |
| OPEN_ITEMS.md | ~150 | Active work only; keep lean |
| plans/features/* | 100 | Living specs — update when behavior changes |
| plans work items | 120 | Epics/stories/tasks (status-named) |

**OPEN_ITEMS hygiene:** Resolved items are deleted outright — the spec layer
(`plans/features/`) is the permanent record. Active section → full task detail. Backlog → title, one-line context,
plan link — promote to Active before adding checklists.

## Environment note

Sub-agents do not automatically see gitignored files (e.g. `.env`).
