# Off-Path Issues Log

Running log of shortcomings discovered while implementing scoped work packages.
The team rule: when a dev finds an issue outside their current lane, they write
it here instead of fixing it inline, so it can be triaged as a separate task.

Format per entry:

- **ID** — short title
- **Found during** — work package / context
- **Status** — `open` | `resolved` | `tracked`
- **Severity** — `low` | `medium` | `high`
- Details + suggested owner/next step.

---

## OPI-001 — Repo `.env` leaks into the dashboard unit test environment

- **Found during:** UI-A (route/shell rewrite), surfaced by `SignInPage` test.
- **Status:** resolved (mitigation in place); root cause `tracked`.
- **Severity:** medium (was causing a non-deterministic test failure locally).

`apps/dashboard/vite.config.ts` sets `envDir: '../../'`, so the repo-root `.env`
is loaded into `import.meta.env` during the Vitest run. When a developer has a
real `VITE_TURNSTILE_SITE_KEY` set, `TurnstileSlot` takes its real-challenge
path and never emits the dev-bypass token, breaking auth tests that assume the
bypass.

**Mitigation applied:** `apps/dashboard/src/test/setup.ts` now stubs
`VITE_TURNSTILE_SITE_KEY=''` for the offline unit suite.

**Follow-up to consider (separate task):** decide whether unit tests should load
the root `.env` at all, or whether test-relevant `VITE_*` values should be
pinned in a dedicated test env file so behavior never depends on a developer's
local secrets.

---

## OPI-002 — Stale "design/customizer deferred" comments in shared packages

- **Found during:** UI-A/UI-B review against the implementation brief.
- **Status:** open (assigned to UI-E cleanup).
- **Severity:** low (comments only; no behavioral impact).

`packages/types/src/models.ts` and `packages/api-client/src/widgets.ts` still
contain comments describing the design customizer as deferred. The designer
(WP-16) exists, so these are misleading. UI-E owns the stale-reference sweep
(`Home`, `/home`, `DEFERRED`, `Design coming soon`, customizer-deferred notes).

---

## OPI-003 — Widget card name link depends on the widget-detail index redirect

- **Found during:** UI-B (widget card rewrite).
- **Status:** resolved in UI-C.
- **Severity:** low.

The card name links to `/widgets/:id` (the detail index). UI-C changed that
index to redirect to `overview`, so the name link now lands on the widget
Overview tab as intended.

---

## OPI-004 — No widget lifecycle status in the Phase 1 data model

- **Found during:** UI-C (widget detail header + Overview tab).
- **Status:** open (tracked for a future task).
- **Severity:** low.

`UI_DESIGN.md` shows a widget detail header with name / type / **status**, and
the Overview spec lists "Identity and status". The Phase 1 `Widget` model
(`packages/types`) has no status field (no active/paused/draft lifecycle), so
the header shows name + type only and the Overview tab uses embed readiness
("Your widget is ready to embed") rather than a fabricated status. If a real
lifecycle status is wanted, it needs a data-model + API addition and should be
scoped as its own task.

---

## OPI-005 — No "most recent X announcements" limit in the widget config

- **Found during:** UI-D (designer Basics tab); product clarification from owner.
- **Status:** open (tracked for a dedicated task).
- **Severity:** medium (product behavior gap, not a defect).

Product intent: a widget shows the most recent X published announcements, where
X is configurable. The Phase 1 `WidgetConfig` (`packages/types/src/models.ts`)
has no item-count field, and the widget-runtime renderer has no corresponding
limit input. Implementing this spans three layers — `@announceit/types`
(`WidgetConfig.maxItems` or similar), `@announceit/api-client` mapping, and the
`apps/widget-runtime` renderer/query — plus a Designer control (likely the
Layout tab) and tests. Deliberately deferred from UI-D to keep that work package
scoped; recommend a dedicated task spanning types → api-client → runtime → UI.
