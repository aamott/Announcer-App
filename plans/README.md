# Plans

Two layers, two lifecycles:

| Layer | Where | Lifecycle |
|-------|-------|-----------|
| **Specs** — what the system *is* | `features/*.md` | Evergreen. Updated as part of every story's acceptance. Never deleted. |
| **Work** — what to do *next* | status-named files (epics/stories/tasks) | Ephemeral. Renamed on status change, **deleted after review** when complete. |

**Not** for live status snapshots — use `STATUS.md`.

## Source of truth

Code + migrations > `features/*` (specs) > work items > `archive/*`

Do not implement from `archive/`. If plans conflict with code, fix the plan or
stop and report.

## Work item naming

```
plans/
├── <status>-<epic>-<difficulty>.md            # epic at top level
├── <epic>/
│   └── <status>-<story>-<difficulty>.md       # stories inside epic folder
└── other_tasks/
    └── <status>-<task>-<difficulty>-<urgency>.md
```

Statuses: `pending`, `active`, `blocked`, `complete`. Scan `ls` for portfolio
state — never open a file just to learn its status. On status change, rename
the file; update links and `STATUS.md` in the same commit.

## Specs (living documentation)

| Document | Topics |
|----------|--------|
| features/auth.md | Auth, roles, collaborators, ownership |
| features/billing.md | Tiers, included usage, billable views |
| features/billing-payg.md | PAYG, caps, thresholds, Stripe events |
| features/database.md | Tables, RLS, migrations |
| features/email.md | Resend, notification types |
| features/security.md | Turnstile, fraud guards |
| features/infrastructure.md | Cloudflare, caching, deploy units |
| features/testing.md | Critical paths, harness |
| features/ui-design-core.md | End-state shell, navigation philosophy |
| features/ui-design-widgets.md | End-state widget cards, detail model |

Specs describe current reality, not history. When a story changes behavior,
updating the relevant spec is part of its acceptance criteria.

## Suggestions (unphased ideas)

`suggestions/` — not work items until promoted into an epic or `other_tasks/`.

## Design principles

- **No speculative generality in new work** (decided 2026-12-02): spec and build
  for the widget type/feature at hand; generalize when a second real consumer
  exists. Existing abstractions (wizard, designer, admin SPA) are kept — cutting
  working tested code is its own waste — but revisit them with real Phase 2
  requirements in hand rather than extending them speculatively.
- **Honest specs:** if enforcement is best-effort or a control is manual, the spec
  says so. Product copy must never promise what the system can't guarantee.

## Agent workflow

1. Read `architecture.md` + `STATUS.md`
2. `ls plans/` — pick work by status-prefixed filename
3. Read the story + its epic summary + only the specs the story touches
4. On completion: update specs, rename story to `complete-`, update `STATUS.md`
5. If plans conflict, stop and report — do not pick silently

## Linking between plans

Write cross-references as repo-rooted backtick paths (`` `plans/features/auth.md` ``)
or standard relative markdown links. Both are validated by `npm run lint:docs`
(part of `npm run lint`, CI, and the pre-push gate) — broken references fail the
build. Deliberate forward references (files a plan says will be authored) need
`<!-- docs-links-ignore -->` on the line. `plans/archive/` is exempt.

## Line limits

| Path | Max lines |
|------|-----------|
| features/* | 100 |
| epics, stories, tasks | 120 |
| suggestions/* | 100 |

Split before adding content.
