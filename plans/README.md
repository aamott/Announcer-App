# Plans

Two layers, two lifecycles:

| Layer                            | Where                                    | Lifecycle                                                                    |
| -------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------- |
| **Specs** — what the system _is_ | `features/*.md`                          | Evergreen. Updated as part of every story's acceptance. Never deleted.       |
| **Work** — what to do _next_     | status-named files (epics/stories/tasks) | Ephemeral. Renamed on status change, **deleted after review** when complete. |

## Source of truth

Per `AGENTS.md`: code + migrations > `features/*` (specs) > work items.
If plans conflict with code, fix the plan or stop and report.

## Work item naming

```
plans/
├── <status>-<epic>-<difficulty>.md            # epic at top level
├── <epic>/
│   └── <status>-<story>-<difficulty>.md       # stories inside epic folder
└── other_tasks/
    └── <status>-<task>-<difficulty>[-<urgency>].md
```

Statuses: `pending`, `active`, `blocked`, `complete`. Difficulty values:
`small`, `medium`, `large`. Non-epic tasks may append urgency (`low`, `med`,
`high`); omit urgency for the default `med`. Scan `ls` for portfolio
state — never open a file just to learn its status. On status change, rename
the file in the same commit as the work. Because references use stable slugs,
status renames do not require link updates.

## Specs (living documentation)

| Document                      | Topics                                         |
| ----------------------------- | ---------------------------------------------- |
| features/auth.md              | Auth, roles, collaborators, ownership          |
| features/billing.md           | Tiers, included usage, billable views          |
| features/billing-payg.md      | PAYG, caps, thresholds, Stripe events          |
| features/database.md          | Tables, RLS, migrations                        |
| features/email.md             | Resend, notification types                     |
| features/security.md          | Turnstile, fraud guards                        |
| features/infrastructure.md    | Cloudflare, caching, deploy units              |
| features/testing.md           | Critical paths, harness                        |
| features/ui-design-core.md    | End-state shell, navigation philosophy         |
| features/ui-design-widgets.md | End-state widget cards, detail model, designer |

Specs describe current reality, not history. When a story changes behavior,
updating the relevant spec is part of its acceptance criteria.

## Design principles

- **No speculative generality in new work** (decided 2026-12-02): spec and build
  for the widget type/feature at hand; generalize when a second real consumer
  exists. Existing abstractions (wizard, designer, admin SPA) are kept — cutting
  working tested code is its own waste — but revisit them with real Phase 2
  requirements in hand rather than extending them speculatively.
- **Honest specs:** if enforcement is best-effort or a control is manual, the spec
  says so. Product copy must never promise what the system can't guarantee.

## Agent workflow

1. Read `architecture.md` + `OPEN_ITEMS.md`
2. `ls plans/` — pick work by status-prefixed filename (filenames ARE the status;
   there is no separate status document)
3. Read the story + its epic summary + only the specs the story touches
4. On completion: update specs, rename story to `complete-`
5. If plans conflict, stop and report — do not pick silently

## Linking between plans

Write references to evergreen files as repo-rooted backtick paths
(`plans/features/auth.md`) or standard relative markdown links.

Refer to work items by stable slug in plan-reference form, never by statusful
filename — status and difficulty metadata change, while the slug should not:

- Epic: `plan:<epic-slug>`
- Story: `plan:<story-slug>`
- Task: `plan:<task-slug>`

Keep slugs unique across epics, stories, and tasks. `npm run lint:docs` (part of
`npm run lint`, CI, and the pre-push gate) validates file links and plan refs,
and rejects references to statusful work-item filenames. Deliberate forward
references need `<!-- docs-links-ignore -->` on the line.

## Line limits

See the documentation-duties table in `AGENTS.md`. Split before adding content.
