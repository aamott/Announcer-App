---
name: plan-management
description: Create, discover, update, and complete this project's epic and story plans using status-visible filenames. Use when planning work, choosing the next epic or story, updating plan status, or working under plans/.
---

# Plan Management

Two layers, two lifecycles:

- **Specs** (`plans/features/*.md`) — evergreen documentation of what the
  system _is_. Never carry status; never deleted.
- **Work items** (epics, stories, tasks) — ephemeral units of work with
  status-visible filenames. Renamed on status change; deleted after review
  once complete.

## Layout

```
plans/
├── status-epic-difficulty.md          # epic files at top level
├── <epic>/                            # folder named after the epic
│   └── status-story-difficulty.md     # stories inside
├── features/                          # living specs — NOT work items
└── other_tasks/                       # bugs, chores, etc.
    └── status-task-difficulty[-urgency].md
```

Use `pending`, `active`, `blocked`, or `complete` as the status prefix. Epic
and story filenames carry difficulty (`small`, `medium`, or `large`). Non-epic
tasks in `other_tasks/` may append urgency (`low`, `med`, or `high`); omit
urgency for the default `med`. Stories inherit urgency from their epic.

## Discover work

1. List `plans/` before opening plans; status-prefixed epic files reveal the portfolio state.
2. List the chosen epic folder to find its status-prefixed stories; read only the story being worked and its epic summary.
3. Read only the `features/` specs the story touches — specs are reference, not work items.
4. Use `OPEN_ITEMS.md` for active-work detail. There is no separate status document — filenames are the status.

## Name and update work

- Epics: `<status>-<epic>-<difficulty>.md` at the top level of `plans/`, with a sibling `<epic>/` folder holding its stories.
- Stories: `<status>-<story>-<difficulty>.md` inside the epic's folder.
- Non-epic tasks (bugs, chores): `<status>-<task>-<difficulty>[-<urgency>].md` inside `plans/other_tasks/`.
- On a status change, rename the file; do not copy it or leave a stale status in its filename. Update the epic summary in the same change.
- Refer to work items in prose by stable slug (`plan:<work-item-slug>`), not by statusful filename. Keep slugs unique across epics, stories, and tasks; `npm run lint:docs` validates these references.
- Keep plans concise and executable in one branch/work item. Record deferred gaps in `OPEN_ITEMS.md` backlog, not by silently expanding a story.

## Complete work

A story is not complete until:

1. Its acceptance criteria pass, **including updating the living specs** in
   `plans/features/` so they describe the new reality — durable knowledge
   moves from the ephemeral story into the evergreen spec.
2. The story file is renamed `complete-<story>-<difficulty>.md`.
3. After review, the reviewer **deletes** the story file — the spec layer is
   now the permanent record.
