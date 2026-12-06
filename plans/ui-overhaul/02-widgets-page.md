# Widgets Page — Table Redesign Exploration (Surface #2, P0)

> ## Decided direction (owner-approved)
>
> - **Approach C — the responsive hybrid — is approved** (decision point 1): real table ≥768px, stacked row-cards below 768px. Search + filters up top, URL-synced; pagination at 25; bulk actions deferred.
> - **Shared widgets appear in the same table** as owned ones, with an owner/access subline in plain language ("Maya Rivera's widget · you can manage announcements") — no separate hub or grouping. See `08-sharing.md`.
> - Row actions change with the widget-page redesign: there are no more tabs, so "Publish"/"Design" row targets become the widget page and the designer route respectively (see `04-widget-detail.md`).
>
> Superseded below: Approach A (full table everywhere) and B (expandable rows) as primary candidates. Still binding: the column inventory and data-cost honesty, the filter bar design, setup-incomplete pinning/tint, pagination verdict, and the build order.

---

ASCII wireframe exploration only. No HTML/CSS/JS. Three table-centric approaches at four viewports (360 / 768 / 1280 / 1920), plus explicit column inventory, filter bar design, selection/pagination/onboarding treatment, comparison, and recommendation.

---

## 0. Ground truth (what the data actually supports)

### Widget model fields (`packages/types/src/models.ts`)

| Field | Type | Notes for list display |
| --- | --- | --- |
| `name` | string | Primary identifier. Unbounded length — must truncate/wrap. |
| `type` | `'announcement'` | Only one real type today; future: blog/changelog/status/newsletter. Low information now, high future value. |
| `status` | `'active' \| 'draft' \| 'archived'` | Deletion is NOT a status — it's `deletedAt` tombstone, and deleted widgets are hidden from the list entirely. `restricted` is NOT a lifecycle status either; it's a billing overlay state (fails open). |
| `firstServedAt` | ISO \| null | Embed-verification evidence. `null` = never served to a browser-originated embed request. This is the activation-critical field. |
| `createdAt` / `updatedAt` | ISO | Sortable temporal columns. |
| `ownerId` | string | Customer may see widgets they collaborate on but don't own. Ownership matters for caps and delete rights. |
| `config` | object | Detail-only; never a column. |
| `deletedAt` | ISO \| null | Rows with a tombstone are already excluded from this list. |

### Fields that do NOT exist on Widget (important!)

- **Views this month** — lives in `usage_events`, needs an aggregation query (per-widget, current billing period). This is a join/rollup the list endpoint does not currently provide.
- **Content count** — lives in `announcements`, needs a count aggregation.
- **Embed-verified?** — derivable client-side today: `firstServedAt !== null`. Cheap.
- **Onboarding/setup-complete** — derivable composite: published content exists + `firstServedAt` set. Content-published state per widget needs the announcements join.

Design consequence: two cost tiers of columns — **free columns** (on the Widget row or trivially derivable) vs **rollup columns** (require aggregation). Approach A uses rollups optimistically; all approaches must degrade gracefully if rollups are unavailable or slow (show `–`, never block the table).

### Lifecycle reality check

- Statuses shown in UI: `active` (unbadged norm), `draft` (warning tone), `archived` (neutral tone). There is no `restricted` or `deleted` badge in this list. Restricted-state surfacing belongs in a billing banner/row hint later — out of scope for v1 columns but noted in extensibility.
- Existing row actions (from `WidgetCard`): **Publish** (→ content tab), **Design** (→ design tab), kebab: Clone, Copy embed code, Sharing, Settings, Archive/Restore, Delete (confirmed). Role-gated via `PermissionGate`; actions are UX-only, RLS is the real guard.
- Tier cap: creation disabled at cap with explanatory copy — the `+ New Widget` button and its disabled state must survive the redesign.

### Primitives inventory

- Exists: `Input`, `Select`, `Badge`, `Button`, `Skeleton`, `EmptyState`, `Spinner`, `StatusMessage`, `AlertBanner`. KebabMenu exists in-app (promote candidate).
- **Missing: Table, SearchInput, Pagination, Tooltip, DropdownMenu (shared).** Implementation cost estimates below include building these.

---

## 1. Column inventory (shared across approaches)

### Column candidates, ranked

| # | Column | Source | Width / behavior | Sortable | Verdict |
| --- | --- | --- | --- | --- | --- |
| 1 | **Name** | row | fluid min 160px; truncate with ellipsis + full name in `title`/tooltip; `wrap-anywhere` fallback for long unbroken names | yes (alpha, default) | **column everywhere** — row-click target |
| 2 | **Status** | row | fixed ~90px; Badge, `active` renders as subtle success dot + text OR nothing per current convention — decision: badge ALL statuses in table for scanability (departing from card norm; rationale below) | yes (grouping) | **column everywhere** |
| 3 | **Embed** (verified) | derived `firstServedAt` | fixed ~80–100px; two states: `✓ Live` (success) / `Not serving` (warning/muted). Tooltip: "First browser serve recorded Mar 3" vs "No browser serve yet — finish setup" | yes (nulls last) | **column everywhere** — activation-critical |
| 4 | **Views (mo)** | rollup | fixed ~80px, right-aligned numeric, tabular figures; `–` when rollup unavailable | yes (desc default direction) | **column in A; expander/drawer in B; second line in C-mobile** |
| 5 | **Content** (count) | rollup | fixed ~70px, right-aligned; `0` is a signal (warning tint when status=active and count=0) | yes | **column in A only; elsewhere progressive disclosure** |
| 6 | **Type** | row | fixed ~100px; Badge. Near-zero information while only `announcement` exists | yes | **hidden by default until a 2nd type ships; kept in column model + filter schema now** |
| 7 | **Created** | row | fixed ~110px; relative (`Mar 3`) with absolute in tooltip | yes | **column in A at ≥1280 only; expander in B** |
| 8 | **Updated** | row | same as Created | yes | expander/drawer only — sorting still useful |
| 9 | **Owner/role** | row + collab | fixed ~90px; `Owner`/`Editor`/`Viewer` chip — matters because list mixes owned + shared widgets | no | **column in A at 1920; expander in B** |
| 10 | **Actions** | — | fixed ~48px, kebab, always last, sticky-right at horizontal scroll | — | **column everywhere** |

### Truncation strategy

- Name: `minmax(160px, 1fr)`, single-line ellipsis at ≥768, two-line clamp at 360 (names carry meaning; full truncation on mobile hides identity). Never wrap the whole table for one long name.
- All numeric columns right-aligned with `tabular-nums` so scanlines compare cleanly.
- No column ever truncates a Badge — badges size to content.

### Row-click vs row actions

- **Row click target: the Name cell only** (an actual link to `/widgets/:id`). Whole-row click is rejected: it conflicts with text selection, keyboard interaction, nested interactive elements, and breaks a11y expectations for tables. (Exception: Approach C's mobile card-rows, where the whole card surface is one link — single interactive element, no conflict.)
- **Keyboard:** rows are not focusable as a unit. Instead: Name link is the tab stop per row; kebab button is a second tab stop. Optional enhancement (all approaches): roving arrow-key navigation within the table grid (`role="grid"` opt-in) — flagged as phase 2, since grid semantics require managed focus engineering. v1 ships `role="table"` + native tab order.

### Status badge decision

Current cards never badge `active` ("it is the norm"). In a table, scanning a column of mixed empty cells and badges is harder than scanning a uniform column. **Recommendation: in the table, render all three statuses as badges** (`active` = success tone) — uniform scanline, and it future-proofs a `restricted` indicator slotting into the same column. The lifecycle copy helpers stay unchanged; this is purely a list-display decision.

---

## 2. Search + filter bar design (shared across approaches)

### Anatomy (desktop, single row)

```
┌─────────────────────────────────────────────────────────────────────────┐
│ [🔍 Search widgets…                              ✕] [Status ▾] [Embed ▾] │
└─────────────────────────────────────────────────────────────────────────┘
```

- **SearchInput**: debounced 300ms, clear `✕` button appears when non-empty, `type="search"`, matches `name` substring case-insensitively (client-side for <500 rows; server-side `ilike` if server pagination lands). `Esc` clears when focused.
- **Status filter** (Select/multi-chip): `All / Active / Draft / Archived`. Default `All` EXCLUDING archived? No — default `All` including archived, since restore flows need archived findable. Multi-select checkbox-dropdown is overkill for 3 values; use a Select for v1, segmented chips if space allows.
- **Embed filter**: `All / Verified / Not serving`. This is the activation lever — an owner can instantly find every widget that never went live.
- **Type filter**: schema reserved, UI hidden until a second widget type exists. Don't ship a one-option filter.

### Active-filter indication

```
[🔍 "spring" ✕] [Status: Active ✕] [Embed: Not serving ✕]   Clear all
```

Active filters render as removable pills below (single-row bar) or inline (collapsed bar). "Clear all" appears only when ≥1 filter active. Result count line: `7 of 23 widgets`.

### URL-synced state

**Yes — filters and search live in query params**: `/widgets?q=spring&status=active&embed=unverified&sort=views&dir=desc&page=2`. Rationale: shareable/bookmarkable views, browser back/forward works as expected, deep-linkable from onboarding checklist ("show me widgets not serving"). Params omitted when at default. This is cheap with React Router search params and should be non-negotiable.

### Collapse behavior at 360px

Chosen pattern: **search always visible; filters behind a "Filters" button that opens a bottom sheet**; active filter count badged on the button; active pills render in a horizontally scrollable strip below.

```
┌────────────────────────────┐
│ [🔍 Search…          ✕]    │
│ [⚲ Filters (2) ]  [+ New]  │
│ [Status: Active ✕] [Embed…✕]│ ← scrollable pill strip →
└────────────────────────────┘
```

Horizontal-scroll chips were considered and rejected as the _input_ mechanism (fiddly for multi-value state, no room for growth) but retained as the _display_ mechanism for active pills. Bottom sheet reuses the existing `Dialog` primitive pattern (modal, focus-trapped, swipe/esc dismiss).

---

## 3. Bulk selection — verdict: premature, design-reserved

A customer with 5 widgets gains nothing from bulk ops; the plausible bulk actions (archive, delete) are destructive and rare. Per AGENTS.md guidance against speculative generality: **do not build bulk selection now**. Reserve it in the layout: the table's first column slot is where a checkbox column would go, and the filter bar has room for a contextual bulk-action bar that would replace pills when selection is active. Documented, not built. Revisit when widget types multiply or agency accounts with 100+ widgets appear.

## 4. Pagination vs infinite scroll — verdict: paginate, page size 25

- 5-widget customer: pagination never renders (hide controls under one page). Zero cost.
- 500-widget customer: infinite scroll is hostile — no positional memory, footers unreachable, `End` key broken, browser-find broken across unloaded rows, and the URL can't encode position.
- Tables are scanning/comparison interfaces; pagination + sort + filter is the coherent model. Infinite scroll is a feed pattern; this is not a feed.
- Page size 25. Server-side pagination becomes necessary around the same time server-side search does — design the API contract now (`limit/offset` or cursor), implement client-side first since `listWidgets` already returns everything (fine to a few hundred rows).
- Controls: `← Prev | Page 2 of 9 | Next →` + page-size selector at ≥1280. Keyboard-focusable, `aria-live` announcer for page changes.

## 5. Onboarding / incomplete-setup surfacing

This is the activation-critical concern. Per-widget truth available: `firstServedAt` (embed verified) and published-content existence (needs rollup). Design treatment, shared by all approaches:

1. **"Not serving" state in the Embed column** — warning tone, not neutral. It should be the most visually urgent cell in the table after destructive actions.
2. **Setup progress affordance**: widgets that are not fully live (`firstServedAt === null` OR zero published content) get a small inline progress cue — a `2/4 setup` style micro-label or dotted progress pip row in the Name/expander area, plus a `Finish setup` action as the FIRST item in that row's kebab menu (deep-links to `/widgets/:id` overview where verification UI lives).
3. **Sort bias**: default sort keeps never-served, non-archived widgets surfaced — recommendation: default sort = `updatedAt desc` EXCEPT setup-incomplete active/draft widgets pin to top with a subtle `surface-raised` row tint (left accent border `border-warning` token). Pinning beats sorting here because the user shouldn't have to know the filter exists to see the problem. The Embed filter then serves power users.
4. Row tint must remain subtle in dark mode — token `--warning` at low alpha background, never saturated fills.

---

## 6. Approach A — Classic full data table

The literal ask: "a table, with search and filters up top." All columns, full width, pagination. Table degrades by _dropping columns_ at narrow widths (priority order) rather than changing shape — at 360 it's a 3-column table (Name, Status, Actions), which is honestly a table in name only. Horizontal scroll rejected for primary data (scanning a wide table sideways on a phone is miserable); column-drop is the lesser evil.

### A @ 1920px

```
┌──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│ Widgets                                                                    [+ New Widget]                                        │
│ Create and configure your announcement widgets.                                                                                  │
│                                                                                                                                  │
│ ┌─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐  │
│ │ [🔍 Search widgets…                                      ] [Status: All ▾] [Embed: All ▾]                                     │  │
│ └─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘  │
│ 23 widgets                                                                                                                       │
│ ┌────────────┬──────────┬────────┬────────┬──────────┬──────────┬────────┬──────────┬────┐                                       │
│ │ Name     ↕ │ Status   │ Embed  │Views mo│ Content  │ Created  │Updated │ Role     │    │                                       │
│ ├────────────┼──────────┼────────┼────────┼──────────┼──────────┼────────┼──────────┼────┤                                       │
│ │▍Spring Sale│ ▣ Active │ ✓ Live │ 12,408 │    4     │ Mar 3    │ 2h ago │ Owner    │ ⋯  │  ← ▍ = warning-tinted row            │
│ │  banner    │          │        │        │          │          │        │          │    │    (setup incomplete, pinned top)    │
│ ├────────────┼──────────┼────────┼────────┼──────────┼──────────┼────────┼──────────┼────┤                                       │
│ │▍Homepage   │ ▣ Draft  │ ⚠ Not  │      – │    0     │ Apr 18   │ 3d ago │ Owner    │ ⋯  │                                      │
│ │  hero      │          │ serving│        │          │          │        │          │    │                                      │
│ ├────────────┼──────────┼────────┼────────┼──────────┼──────────┼────────┼──────────┼────┤                                       │
│ │ Checkout   │ ▣ Active │ ✓ Live │  3,912 │    2     │ Jan 22   │ 5d ago │ Editor   │ ⋯  │                                      │
│ │ notices    │          │        │        │          │          │        │          │    │                                      │
│ ├────────────┼──────────┼────────┼────────┼──────────┼──────────┼────────┼──────────┼────┤                                       │
│ │ Old promo  │ ▣Archived│      – │      – │    1     │ Nov 4    │ 4mo ago│ Owner    │ ⋯  │                                      │
│ └────────────┴──────────┴────────┴────────┴──────────┴──────────┴────────┴──────────┴────┘                                       │
│                                              [← Prev]  Page 1 of 1  [Next →]   [25 / page ▾]                                     │
└──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

Note: at 1920 the table does NOT stretch full width — cap at ~1400px max-width. Full-width tables on ultra-wide monitors destroy scanlines (eye travel of 600px+ per row). Extra space stays empty; this is correct, not wasted.

### A @ 1280px — drops Role, Updated

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ Widgets                                                          [+ New Widget]      │
│ ┌──────────────────────────────────────────────────────────────────────────────────┐ │
│ │ [🔍 Search widgets…                          ] [Status: All ▾] [Embed: All ▾]      │ │
│ └──────────────────────────────────────────────────────────────────────────────────┘ │
│ 23 widgets                                                                           │
│ ┌────────────────────┬──────────┬──────────┬────────┬─────────┬──────────┬────┐      │
│ │ Name             ↓ │ Status   │ Embed    │Views mo│ Content │ Created  │    │      │
│ ├────────────────────┼──────────┼──────────┼────────┼─────────┼──────────┼────┤      │
│ │▍Spring Sale banner │ ▣ Active │ ✓ Live   │ 12,408 │    4    │ Mar 3    │ ⋯  │      │
│ │▍Homepage hero      │ ▣ Draft  │ ⚠ Not s… │      – │    0    │ Apr 18   │ ⋯  │      │
│ │ Checkout notices   │ ▣ Active │ ✓ Live   │  3,912 │    2    │ Jan 22   │ ⋯  │      │
│ └────────────────────┴──────────┴──────────┴────────┴─────────┴──────────┴────┘      │
│                            [← Prev]  Page 1 of 1  [Next →]      [25 / page ▾]        │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

### A @ 768px — drops Created/Content/Views; filter bar wraps to two rows

```
┌──────────────────────────────────────────────────────────────┐
│ Widgets                                  [+ New Widget]      │
│ ┌──────────────────────────────────────────────────────────┐ │
│ │ [🔍 Search widgets…                    ]                 │ │
│ │ [Status: All ▾]  [Embed: All ▾]                          │ │
│ └──────────────────────────────────────────────────────────┘ │
│ 23 widgets                                                   │
│ ┌──────────────────────────┬──────────┬────────────┬────┐    │
│ │ Name                   ↓ │ Status   │ Embed      │    │    │
│ ├──────────────────────────┼──────────┼────────────┼────┤    │
│ │▍Spring Sale banner       │ ▣ Active │ ✓ Live     │ ⋯  │    │
│ │▍Homepage hero            │ ▣ Draft  │ ⚠ Not ser… │ ⋯  │    │
│ │ Checkout notices         │ ▣ Active │ ✓ Live     │ ⋯  │    │
│ └──────────────────────────┴──────────┴────────────┴────┘    │
│              [← Prev]  Page 1 of 1  [Next →]                 │
└──────────────────────────────────────────────────────────────┘
```

### A @ 360px — 3 columns; filters in bottom sheet; the weak point of this approach

```
┌──────────────────────────────┐
│ Widgets                      │
│ ┌──────────────────────────┐ │
│ │ [🔍 Search…        ✕]    │ │
│ │ [⚲ Filters]   [+ New]    │ │
│ └──────────────────────────┘ │
│ 23 widgets                   │
│ ┌────────────────┬───────┬─┐ │
│ │ Name           │Status │ │ │
│ ├────────────────┼───────┼─┤ │
│ │▍Spring Sale    │Active │⋯│ │
│ │  banner        │✓ Live │ │ │  ← embed state collapses into
│ ├────────────────┼───────┼─┤ │    status cell as 2nd line;
│ │▍Homepage hero  │Draft  │⋯│ │    this is no longer really
│ │                │⚠ Not  │ │ │    a readable "table"
│ │                │serving│ │ │
│ ├────────────────┼───────┼─┤ │
│ │ Checkout noti… │Active │⋯│ │
│ └────────────────┴───────┴─┘ │
│    [←] Page 1 of 1 [→]       │
└──────────────────────────────┘
```

### A — states

```
EMPTY (no widgets):                EMPTY RESULTS (search/filter):        LOADING (skeleton):
┌──────────────────────────────┐   ┌──────────────────────────────┐      ┌───────────┬───────┬────┐
│                              │   │ No widgets match "zzzz".     │      │ Name      │Status │    │
│      ┌────────────┐          │   │ ┌──────────────────────────┐ │      ├───────────┼───────┼────┤
│      │  (illustr.) │          │   │ Try different keywords or  │ │      │ ▒▒▒▒▒▒▒   │▒▒▒▒   │ ▒  │
│      └────────────┘          │   │ [Clear search and filters] │ │      │ ▒▒▒▒▒▒▒▒▒ │▒▒▒▒   │ ▒  │
│   No widgets yet             │   └──────────────────────────────┘      │ ▒▒▒▒▒     │▒▒▒▒   │ ▒  │
│   Create a widget, customize │   (filter bar stays interactive —       └───────────┴───────┴────┘
│   it, and copy the embed     │    user can edit query in place)        skeleton rows match final
│   code to add it to your     │                                          row height; 5 rows; header
│   site.                      │                                          renders immediately so the
│   [Create your first widget] │                                          layout doesn't shift
└──────────────────────────────┘
```

### A assessment

- Strengths: exactly what was asked; maximal comparison power; sortable everything; simplest mental model.
- Weaknesses: 360px is a degraded experience hiding behind the word "table"; column-drop logic means the same user sees different data at different widths with no control; rollup columns (views/content) add real backend cost for data many rows don't need at a glance.

---

## 7. Approach B — Compact table + expandable rows

Fewer columns (Name, Status, Embed, Actions — the four scan-critical facts), everything else behind a per-row expander chevron. Expanded row reveals a detail sheet inline: views, content count, created/updated, role, quick actions, setup checklist mini-state. At 360 the expander IS the mobile answer — the table stays a real table at every width because it never carries more than 4 columns.

### B @ 1280px (one row expanded)

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ Widgets                                                          [+ New Widget]      │
│ ┌──────────────────────────────────────────────────────────────────────────────────┐ │
│ │ [🔍 Search widgets…                          ] [Status: All ▾] [Embed: All ▾]      │ │
│ └──────────────────────────────────────────────────────────────────────────────────┘ │
│ 23 widgets                                                                           │
│ ┌───┬────────────────────────┬──────────┬────────────┬────────┬────┐                 │
│ │   │ Name                 ↓ │ Status   │ Embed      │Views mo│    │                 │
│ ├───┼────────────────────────┼──────────┼────────────┼────────┼────┤                 │
│ │ ▸ │▍Spring Sale banner     │ ▣ Active │ ✓ Live     │ 12,408 │ ⋯  │                 │
│ ├───┼────────────────────────┼──────────┼────────────┼────────┼────┤                 │
│ │ ▾ │▍Homepage hero          │ ▣ Draft  │ ⚠ Not ser… │      – │ ⋯  │                 │
│ │   │ ┌──────────────────────────────────────────────────────────────────────────┐   │ │
│ │   │ │ Setup: ■ created · ■ content? · □ copied · □ serving          2/4 done   │   │ │
│ │   │ │ Views this month      –      Content items     0  ⚠ nothing published    │   │ │
│ │   │ │ Created  Apr 18            Updated   3d ago    Role       Owner          │   │ │
│ │   │ │ [Finish setup →] [Publish] [Design] [Copy embed code]                    │   │ │
│ │   │ └──────────────────────────────────────────────────────────────────────────┘   │ │
│ ├───┼────────────────────────┼──────────┼────────────┼────────┼────┤                 │
│ │ ▸ │ Checkout notices       │ ▣ Active │ ✓ Live     │  3,912 │ ⋯  │                 │
│ └───┴────────────────────────┴──────────┴────────────┴────────┴────┘                 │
│                            [← Prev]  Page 1 of 1  [Next →]                           │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

Views promoted to a column here because it's the single most-asked "is anyone seeing this?" number — but the row still works if the rollup is missing (`–`).

### B @ 1920px

```
┌────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│ Widgets                                                                                [+ New Widget]          │
│ ┌──────────────────────────────────────────────────────────────────────────────────────────────────────────┐   │
│ │ [🔍 Search widgets…                                              ] [Status: All ▾] [Embed: All ▾]        │   │
│ └──────────────────────────────────────────────────────────────────────────────────────────────────────────┘   │
│ 23 widgets                                                                                                   │
│ ┌───┬──────────────────────────┬──────────┬────────────┬──────────┬──────────┬────────┬────┐                 │
│ │   │ Name                   ↓ │ Status   │ Embed      │ Views mo │ Created  │ Content│    │ ← extra width   │
│ ├───┼──────────────────────────┼──────────┼────────────┼──────────┼──────────┼────────┼────┤   re-adds        │
│ │ ▸ │▍Spring Sale banner       │ ▣ Active │ ✓ Live     │   12,408 │ Mar 3    │   4    │ ⋯  │   Created+      │
│ │ ▾ │▍Homepage hero            │ ▣ Draft  │ ⚠ Not ser… │        – │ Apr 18   │   0    │ ⋯  │   Content as    │
│ │ ▸ │ Checkout notices         │ ▣ Active │ ✓ Live     │    3,912 │ Jan 22   │   2    │ ⋯  │   real columns  │
│ └───┴──────────────────────────┴──────────┴────────────┴──────────┴──────────┴────────┴────┘                 │
│                                     [← Prev]  Page 1 of 1  [Next →]                                          │
└────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

(At 1920, B converges toward A's column set — width is capital, spend it. The difference stays: expander still carries role/updated/setup detail + quick actions.)

### B @ 768px — drops Views/Content/Created back into expander

```
┌──────────────────────────────────────────────────────────────┐
│ Widgets                                  [+ New Widget]      │
│ ┌──────────────────────────────────────────────────────────┐ │
│ │ [🔍 Search widgets…                    ]                 │ │
│ │ [Status: All ▾]  [Embed: All ▾]                          │ │
│ └──────────────────────────────────────────────────────────┘ │
│ 23 widgets                                                   │
│ ┌───┬──────────────────────┬──────────┬────────────┬────┐    │
│ │   │ Name               ↓ │ Status   │ Embed      │    │    │
│ ├───┼──────────────────────┼──────────┼────────────┼────┤    │
│ │ ▸ │▍Spring Sale banner   │ ▣ Active │ ✓ Live     │ ⋯  │    │
│ │ ▾ │▍Homepage hero        │ ▣ Draft  │ ⚠ Not ser… │ ⋯  │    │
│ │   │ ┌───────────────────────────────────────────────┐  │    │
│ │   │ │ Setup 2/4 · Views – · 0 items ⚠ · Owner       │  │    │
│ │   │ │ [Finish setup →] [Copy embed]                 │  │    │
│ │   │ └───────────────────────────────────────────────┘  │    │
│ │ ▸ │ Checkout notices     │ ▣ Active │ ✓ Live     │ ⋯  │    │
│ └───┴──────────────────────┴──────────┴────────────┴────┘    │
│              [← Prev]  Page 1 of 1  [Next →]                 │
└──────────────────────────────────────────────────────────────┘
```

### B @ 360px — still a genuine table; expander becomes the detail view

```
┌──────────────────────────────┐
│ Widgets                      │
│ ┌──────────────────────────┐ │
│ │ [🔍 Search…        ✕]    │ │
│ │ [⚲ Filters]   [+ New]    │ │
│ └──────────────────────────┘ │
│ 23 widgets                   │
│ ┌──┬──────────────┬───────┬┐ │
│ │  │ Name         │Status ││ │
│ ├──┼──────────────┼───────┼┤ │
│ │▸ │▍Spring Sale  │Active │⋯│ │
│ │  │  banner      │✓ Live │ │ │
│ ├──┼──────────────┼───────┼┤ │
│ │▾ │▍Homepage     │Draft  │⋯│ │
│ │  │ hero         │⚠ Not  │ │ │
│ │  │              │serving│ │ │
│ │  │┌──────────────────────┐│ │
│ │  ││ Setup 2/4 — nothing  ││ │
│ │  ││ published, never     ││ │
│ │  ││ served.              ││ │
│ │  ││ Views – · 0 items    ││ │
│ │  ││ Created Apr 18       ││ │
│ │  ││ [Finish setup →]     ││ │
│ │  ││ [Copy embed code]    ││ │
│ │  │└──────────────────────┘│ │
│ ├──┼──────────────┼───────┼┤ │
│ │▸ │Checkout noti…│Active │⋯│ │
│ └──┴──────────────┴───────┴┘ │
│    [←] Page 1 of 1 [→]       │
└──────────────────────────────┘
```

States (empty / empty-results / loading) are structurally identical to A's — same empty state component, same skeleton-row pattern (skeletons render the collapsed 4-column shape, expander never skeletons because rows can't be open during initial load).

### B assessment

- Strengths: table semantics survive at every width; progressive disclosure matches actual attention (most rows never need their detail); expander is a natural home for the setup-progress surfacing AND the quick actions that today live as two visible buttons per card; expander content can lazy-load rollups (performance isolation).
- Weaknesses: expand/collapse table rows are the hardest a11y pattern of the three (`aria-expanded` on the chevron, expanded content as a spanning row with correct semantics, focus management on open/close); comparison of detail data across rows requires expanding multiples; most complex implementation.

---

## 8. Approach C — Responsive hybrid: table on desktop, stacked rows on mobile

Full table ≥768 (like A but curated column set); below 768 the table _transforms_ — same data, re-flowed as stacked row-cards, each a single tap target linking to detail. Not "a table that drops columns" (A) — an intentional second layout. This is the mainstream responsive-data-table pattern (Shopify, Stripe Dashboard both do variants of this).

### C @ 1280px

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ Widgets                                                          [+ New Widget]      │
│ ┌──────────────────────────────────────────────────────────────────────────────────┐ │
│ │ [🔍 Search widgets…                          ] [Status: All ▾] [Embed: All ▾]      │ │
│ └──────────────────────────────────────────────────────────────────────────────────┘ │
│ 23 widgets                                                                           │
│ ┌────────────────────┬──────────┬────────────┬──────────┬──────────┬────┐            │
│ │ Name             ↓ │ Status   │ Embed      │ Views mo │ Updated  │    │            │
│ ├────────────────────┼──────────┼────────────┼──────────┼──────────┼────┤            │
│ │▍Spring Sale banner │ ▣ Active │ ✓ Live     │   12,408 │ 2h ago   │ ⋯  │            │
│ │▍Homepage hero      │ ▣ Draft  │ ⚠ Not ser… │        – │ 3d ago   │ ⋯  │            │
│ │ Checkout notices   │ ▣ Active │ ✓ Live     │    3,912 │ 5d ago   │ ⋯  │            │
│ │ Old promo          │ ▣Archived│          – │        – │ 4mo ago  │ ⋯  │            │
│ └────────────────────┴──────────┴────────────┴──────────┴──────────┴────┘            │
│                            [← Prev]  Page 1 of 1  [Next →]                           │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

### C @ 1920px — adds Created + Content columns, same cap on table max-width as A

```
│ ┌──────────────────────┬──────────┬────────────┬──────────┬─────────┬──────────┬──────────┬────┐   │
│ │ Name               ↓ │ Status   │ Embed      │ Views mo │ Content │ Created  │ Updated  │    │   │
│ ├──────────────────────┼──────────┼────────────┼──────────┼─────────┼──────────┼──────────┼────┤   │
│ │▍Spring Sale banner   │ ▣ Active │ ✓ Live     │   12,408 │    4    │ Mar 3    │ 2h ago   │ ⋯  │   │
│ │▍Homepage hero        │ ▣ Draft  │ ⚠ Not ser… │        – │    0    │ Apr 18   │ 3d ago   │ ⋯  │   │
```

### C @ 768px — the pivot point: keeps table, drops Updated/Views into nothing

```
┌──────────────────────────────────────────────────────────────┐
│ Widgets                                  [+ New Widget]      │
│ ┌──────────────────────────────────────────────────────────┐ │
│ │ [🔍 Search widgets…                    ]                 │ │
│ │ [Status: All ▾]  [Embed: All ▾]                          │ │
│ └──────────────────────────────────────────────────────────┘ │
│ ┌────────────────────────┬──────────┬────────────┬────┐      │
│ │ Name                 ↓ │ Status   │ Embed      │    │      │
│ ├────────────────────────┼──────────┼────────────┼────┤      │
│ │▍Spring Sale banner     │ ▣ Active │ ✓ Live     │ ⋯  │      │
│ │▍Homepage hero          │ ▣ Draft  │ ⚠ Not ser… │ ⋯  │      │
│ └────────────────────────┴──────────┴────────────┴────┘      │
└──────────────────────────────────────────────────────────────┘
```

### C @ 360px — intentionally not a table: stacked row-cards

```
┌──────────────────────────────┐
│ Widgets                      │
│ ┌──────────────────────────┐ │
│ │ [🔍 Search…        ✕]    │ │
│ │ [⚲ Filters]   [+ New]    │ │
│ └──────────────────────────┘ │
│ 23 widgets                   │
│ ┌──────────────────────────┐ │
│ │▍Spring Sale banner     ⋯ │ │  ← whole card = link to detail;
│ │ ▣ Active  ·  ✓ Live      │ │    kebab is the only nested
│ │ 12,408 views · 2h ago    │ │    control (stopPropagation)
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │▍Homepage hero          ⋯ │ │
│ │ ▣ Draft   ·  ⚠ Not serv… │ │
│ │ Setup 2/4 — Finish setup→│ │  ← setup cue inline, tappable
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ Checkout notices       ⋯ │ │
│ │ ▣ Active  ·  ✓ Live      │ │
│ │ 3,912 views · 5d ago     │ │
│ └──────────────────────────┘ │
│    [←] Page 1 of 1 [→]       │
└──────────────────────────────┘
```

Mobile card anatomy: line 1 = name + kebab; line 2 = status + embed badges; line 3 = views + recency, OR setup-progress cue when incomplete (setup cue displaces stats — activation priority). Two-line name clamp allowed.

States: empty / empty-results identical copy to A. Loading skeletons are card-shaped at 360, row-shaped at ≥768 (skeleton must match the layout the user will get — measure by breakpoint, not by guess).

### C assessment

- Strengths: best mobile experience of the three by a wide margin — big tap targets, no sideways compression, setup cues get room to breathe; desktop keeps a true table; each form factor is designed rather than degraded.
- Weaknesses: two layouts to build and maintain (though they share data/row-model); no expander means detail data (content count, role, setup steps) requires navigating to detail — acceptable, since detail tabs exist and are one tap away; sort control at 360 needs a home (put sort inside the Filters sheet: "Sort by: Name/Updated/Views").

---

## 9. Cross-cutting decisions (all approaches)

1. **Semantic tokens only**: row tint for setup-incomplete = `bg-warning/10` + `border-l-2 border-warning`; badges reuse existing `Badge` tones (success/warning/neutral); skeletons use existing `Skeleton`. Dark mode comes free through tokens — no hardcoded alpha values in component code, add token-level alpha variants if missing.
2. **Keyboard navigability**: v1 — native tab order: search → filters → per-row (name link → kebab) → pagination. Sortable headers are real `<button>` inside `<th>` with `aria-sort` on the column. B's expander chevrons are buttons with `aria-expanded`/`aria-controls`. v2 candidate: `role="grid"` with roving tabindex arrow-key navigation — deliberately deferred; grid semantics done badly are worse than table semantics done well.
3. **Sort behavior**: click toggles asc → desc → (third click) clear-to-default. `aria-sort` reflects state. Default: setup-incomplete pinned first, then `updatedAt desc`. Sort params in URL.
4. **Kebab menu content per row** (promote app `KebabMenu` to packages/ui as `DropdownMenu`): Finish setup (conditional, first, only when incomplete) → Publish → Design → Copy embed code → Sharing → Settings → divider → Archive/Restore → Delete (danger tone, confirmed). Same role-gating as today.
5. **Tier cap banner** stays above the table as today (`StatusMessage`), `+ New Widget` disables with tooltip copy.
6. **Rollup loading strategy**: views/content counts load as a second pass after the base list renders — cells show `–` then fill in. Never block the table on aggregations. If rollup endpoint errors, cells stay `–`; fail loud in logs, not in the user's face (this is display degradation, not error swallowing — the base list is intact).
7. **Deleted widgets** never appear (existing contract). **Restricted state**: not a column; when billing restricted-state lands in the dashboard, it should be an account-level banner + possibly a small icon appended in the Status column — the column design leaves room.

---

## 10. Comparison

| Criterion | A — Classic full table | B — Compact + expandable | C — Responsive hybrid |
| --- | --- | --- | --- |
| Scannability (desktop) | ★★★★★ full comparison matrix | ★★★★☆ key columns only, detail hidden | ★★★★☆ curated set, less dense than A |
| Mobile usability (360) | ★★☆☆☆ crushed 3-col table, truncated everything | ★★★★☆ real table but tight; expander tap target small | ★★★★★ purpose-built card rows, big targets |
| Implementation cost | Medium — Table + SearchInput + Pagination primitives; no expander, no second layout | High — primitives + hardest expander a11y + lazy rollups | Medium-high — primitives + second layout, but both layouts simple; no expander |
| A11y of table semantics | ★★★★★ plain `<table>`, sortable `<th>` | ★★★☆☆ expandable rows are easy to get wrong | ★★★★★ table is plain; mobile is a plain list of links — both simple & correct |
| Extensibility (future widget types) | ★★★★☆ Type column + filter slot reserved; column set grows crowded | ★★★★★ expander absorbs type-specific detail gracefully | ★★★★☆ type-specific mobile line 3 gets complicated; filter reserved |
| Onboarding surfacing | ★★★☆☆ pinned tinted rows + badge only | ★★★★★ expander shows full setup state + Finish setup CTA inline | ★★★★☆ mobile line 3 + pinned tint + kebab CTA |
| Matches the literal ask | ★★★★★ exactly "table, search and filters up top" | ★★★★☆ table yes, but the asker may see hidden columns as scope cut | ★★★★☆ table yes — except mobile, where it isn't one (defensibly) |
| Data cost honesty | Needs rollups upfront to justify its columns | Rollups lazy/deferred per expand | Views-only rollup in table; rest deferred to detail page |

## 11. Recommendation: **C — responsive hybrid**, with B's expander as a phase-2 upgrade

Rationale:

1. **Mobile is not a edge case** — the product's entire pitch is "update your website from your phone." Approach A's 360px rendering is the weakest artifact in this document, and shipping it would contradict the product story on the exact device the story is about. C is the only approach where the small-screen design is intentional rather than a collapse.
2. **A11y risk is lowest**. A and C both use plain table semantics on desktop; C's mobile layout is trivially correct (list of links). B's expander is the most valuable _and_ the most dangerous pattern — it's deferred, not rejected: the row-card mobile layout and the desktop table both leave a clean seam for adding expansion later (chevron column slot is already in the column model).
3. **It honors the literal ask**. At every width where a table makes sense, the user gets a table with search and filters up top — exactly as requested. Where a table doesn't make sense, they get something better instead of something technically-a-table.
4. **Cost is honest**: C doesn't require the content-count rollup on day one (views alone justifies its column); the detail tabs already carry the deep data, so nothing is actually lost by omitting an expander in v1.
5. **Extensibility holds**: the Type column slot and filter schema are reserved in the model without shipping dead UI, consistent with the repo invariant against speculative generality.

Recommended build order: (1) promote/build primitives — `Table` (sortable headers), `SearchInput`, `Pagination`, `DropdownMenu`; (2) C's desktop table + filter bar with URL sync; (3) mobile row-card transformation + filter bottom sheet; (4) views rollup second-pass loading; (5) setup-incomplete pinning/tint + Finish setup kebab item; (6) phase 2: evaluate B-style expansion once real usage data shows which details users open most.
