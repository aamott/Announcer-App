# AGENTS.md

## Product

AnnounceIt is a TypeScript monorepo for an embeddable content-widget platform. Phase 1 validates the platform with the Announcement Widget: update your website from your phone without touching your website.

End-state product direction: embed each widget once, then manage its content from the dashboard while AnnounceIt handles data management, hosting, and security. Widgets are locked to approved domains so copied embeds cannot consume the owner's view allowance. The platform is modular across widget types: the Widgets page manages instances by type, the Content page organizes content items across widgets, collaborators receive per-widget role-based permissions, and content items such as announcements and events reuse common fields and components where appropriate.

## Read order

1. `architecture.md` — end-goal system blueprint, staged activation, invariants
2. `plans/README.md` — plan layers, naming, workflow, and references
3. The status-named story for your task and only the `plans/features/` specs it touches
4. `DEPLOYMENT.md` — when changing deploy units, env vars, secrets, database migrations, or production config

This is the repository's only `AGENTS.md`; do not create scoped copies. Do not change this file without explicit user direction, except to keep the File Map accurate after structural changes.

## Branching and promotion

- Feature and fix work merges into `develop`; promote validated work from `develop` into `main`.
- `develop` is the long-lived integration branch for hosted development. `main` is the long-lived production branch. Never delete either branch during routine cleanup.
- Do not merge feature branches directly to `main` unless the owner explicitly declares a hotfix. If `main` diverges, merge it back into `develop` with a merge commit before the next promotion so Git records the reconciliation.
- Do not squash synchronization merges between `main` and `develop`; squashing loses ancestry and recreates merge conflicts later.

## File Map

```text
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
│   ├── migrations/       # Supabase CLI timestamped migrations
│   ├── config.jsonc      # Supabase CLI/local stack config
│   └── seed.sql          # Local dev seed data
├── scripts/              # Automation + validation (verify.mjs, db-verify.mjs, lint-docs-links.mjs)
├── e2e/                  # Playwright Specs (*.spec.ts, fixtures/auth.fixture.ts)
├── plans/                # Living specs (features/) + status-named work items
├── AGENTS.md             # Agent entry point
├── architecture.md       # End-goal system blueprint & invariants
├── DEPLOYMENT.md         # Deployment configs & env var definitions
└── package.json          # Workspace root dependencies & scripts
```

## Project invariants

- Treat `architecture.md` as the end-goal blueprint: dormant, designed-in behavior is not necessarily a missing feature.
- `apps/api` owns privileged server-side mutations. Keep browser/PostgREST writes deliberately narrow and enforce authorization server-side through the API worker and RLS.
- Treat `apps/widget-runtime` as public edge code: validate inputs, minimize trust, protect billable-view recording, and optimize embed performance.
- Put shared contracts in `packages/types` and reusable logic in packages rather than duplicating it across apps.
- Stripe is the billing source of truth. Supabase usage data supports reporting, analytics, and auditing; it never overrides Stripe billing state.
- Preserve the load-bearing multi-widget shell, but avoid speculative generality in new work until a second real consumer exists.

## Engineering standards

- Use strict, fully typed, modular, testable TypeScript. Avoid `any`; use precise types or `unknown` with narrowing.
- Prefer small, focused modules. Treat files approaching 500 lines as refactor candidates; avoid exceeding 800 lines unless generated or justified.
- Fail loudly at appropriate boundaries and return typed results rather than silently swallowing errors.
- Build accessible, mobile-first, reusable UI. Follow the detailed rules in the `ui-development` skill.
- Validate inputs and enforce authorization server-side (RLS + API/worker).
- Prefer native browser elements over scripted ARIA widgets: same-name radio inputs for single-select groups, real buttons for actions, semantic tables for tabular data. Reserve scripted roving-tabindex/managed-focus patterns for widgets with no native equivalent (menus, tab lists) — they are easy to get wrong, and single-select in particular is never one of them.
- Keep `plans/REFACTOR-BACKLOG.md` current: add entries when you notice bloat or structural decay mid-story rather than fixing it in the story diff, and prefer picking up one small backlog item between stories.
- Search for existing implementations before adding new systems.
- Prioritize maintainability, efficiency, and supabase cost.

## Development and verification

- Use TDD, but avoid tests that overly complicate maintenance.

Common commands (see root `package.json` for the current list):

```bash
npm install
npm run dev:dashboard  # customer SPA
npm run dev:api        # API worker
npm run dev:worker     # widget runtime worker
npm run dev:admin      # operator SPA
```

Most integration verification requires `.env`, the dedicated dev Supabase project, and often Stripe test mode. Do not commit secrets or use production credentials for local verification.

During development, before committing, and before declaring work complete, run `npm run verify`. It must pass completely green with no warnings — never make it pass by adding ignores, disabling rules, suppressing warnings, or weakening checks, and never ignore an error without explicit owner authorization. SonarQube findings on open PRs are part of acceptance: fix real findings; triage as false positive only with owner sign-off. Implementing subagents are held to this same bar: their work is not accepted until the lead re-runs verify green and inspects the diff for suppression comments.

Run relevant integration checks:

- Auth/content: `npm run verify:auth`, `npm run verify:content`
- Email: `npm run verify:email`
- Billing: `npm run verify:payg`, `npm run verify:billing-api`, `npm run verify:billing-e2e`
- Widget runtime: `npm run verify:worker`
- Browser: `npm run test:e2e`

See `plans/features/testing.md` for prerequisites and critical paths.

## Plans and documentation

Follow `plans/README.md` and the `plan-management` skill for plan discovery, naming, status changes, linking, and completion. Key reminders:

- Keep evergreen system behavior in `plans/features/*.md`; updating relevant specs is part of story acceptance.
- Work items are ephemeral and status-named (`pending`, `active`, `blocked`, `complete`). Rename the file in the same commit as a status change; there is no separate status document.
- Refer to work items by stable slug (`plan:<work-item-slug>`), never by statusful filename.
- Keep work items concise and executable; link to specs instead of duplicating them.
- After review, delete completed items. Add review action items as stories unless immediately fixable.

Keep documentation within these limits:

| Document              | Max lines | Update when                     |
| --------------------- | --------: | ------------------------------- |
| `architecture.md`     |       200 | Architecture changes            |
| `plans/features/*.md` |       100 | Behavior changes                |
| Plans work items      |       120 | Epics, stories, or tasks change |

Active-work detail, blockers, and acceptance state live directly in the status-named work item file. Delete resolved items after review—the feature specs are the durable record.

## Key Terminology

- **Billable view:** A payload request that reaches the widget runtime and is served, subject to caching and fraud rules in `plans/features/billing.md`.
- **Restricted state:** The widget state entered at the spending/view cap. Enforcement is deliberately best-effort and fails open when billing data cannot be loaded.
- **Operator:** An internal AnnounceIt administrator using the admin app.
- **Widget instance:** One customer-configured embeddable unit with its own content, collaborators, settings, and usage.
