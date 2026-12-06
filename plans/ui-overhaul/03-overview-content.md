# 03 — Overview & Content Page: Layout Explorations

> ## Decided direction (owner-approved)
>
> - **First-run = the compact action-first checklist header** — the owner explicitly liked it. This is the house style: low-chrome, action-first; no marketing heroes, no repeated affordances, no stat tiles as heroes.
> - **Established account: attention triage first** (B's full triage list, ~4 items with overflow) + recently-edited content + compact usage — the "C's skeleton with B's brain" recommendation below stands.
> - **Needs-attention includes pending invitations** with Accept/Decline actions (see `08-sharing.md`) — an addition this doc did not design for.
> - Content page: unified cross-widget list (Approach A) with filters, recently-edited default sort, dialog editing for now — as recommended below.
> - Per-widget setup no longer lives in a widget-page checklist — unverified widgets route into the guided setup focus mode (see `04-widget-detail.md`); overview checklist deep-links accordingly.
>
> Still binding: the attention-item derivation model, the all-clear pattern, the Overview-vs-Content relationship ("returning to work" vs "sweeping work"), and the content-page comparison.

---

ASCII wireframe explorations for the Overview (`/`) and Content (`/content`) surfaces. No HTML/CSS/JS here — layout direction only. Assumes a clean left sidebar app shell (being designed concurrently) and does not touch the widgets table page.

**Viewport legend:** frames are drawn at 360px / 768px / 1280px / 1920px content widths. `░` = sidebar, `·` = empty space, `[...]` = interactive control, `▣` = card/panel boundary.

## Shared design inputs

### Data actually available (no new backend work assumed)

| Data | Source | Notes |
| --- | --- | --- |
| Widget list: name, status (active/draft/archived), `firstServedAt` | `useWidgets` | one account query |
| All announcements: title, content, published, sortOrder, createdAt, updatedAt | `useAnnouncements` | one cross-widget query |
| Per-widget role map (can create/edit/delete per widget) | `usePublishableWidgets` | batched, fail-closed |
| Total views, monthly views, per-widget views | `analytics/metrics.ts` | informational only, never billing truth |
| Spending-cap / restricted state | billing (WP-11 TODO) | "fails open" — absence of data must not alarm |
| Onboarding progress (5 steps) | `deriveOnboardingProgress` | checklist exists, hides itself when complete |

### Key facts that shape the design

- **There are no drafts.** `published: false` _is_ the draft state. The UI should say "Draft" instead of "Unpublished" — same boolean, better mental model.
- **Roles are per-widget.** In a cross-widget list, row A may be editable and row B read-only. Any layout must make edit affordances per-row, never page-global.
- **The activation funnel is the product.** create widget → copy embed → verify live → publish content. Until that completes, nothing else on the page matters much.
- **Metrics are thin** (3 numbers + per-widget breakdown). A metrics-forward overview risks being a worse copy of the real `/analytics` page.
- **Content lists are small** in Phase 1 (one widget type, handful of announcements per widget). Designs must not require volume to look right, but must scale to ~100 rows.

### Realistic test data used in all frames

```
Account: Shoreline Bakery (PAYG, $25/mo spending cap)
Widgets:
  W1 "Homepage Banner"     active    9,214 views/mo   firstServed ✓
  W2 "Checkout Notices"    active      388 views/mo   firstServed ✓   ← RESTRICTED (cap hit)
  W3 "Wholesale Portal"    draft         0 views      never served
Announcements (8):
  A1 "Summer hours start June 1"        published  W1  edited 2h ago
  A2 "We're closed July 4th"            published  W1  edited 3d ago
  A3 "New: sourdough subscriptions"     draft      W1  edited 5h ago
  A4 "Free delivery over $40"           published  W1  edited 2w ago
  A5 "Card processor maintenance…"      published  W2  edited 1d ago
  A6 "Wholesale pricing update"         draft      W3  edited 4d ago
  A7 "Holiday pre-orders open soon"     draft      W3  edited 4d ago
  A8 "Welcome to the portal"            published  W3  edited 1w ago
```

---

# PART 1 — OVERVIEW PAGE

## What is this page FOR?

Three candidate answers, each explored as an approach:

- **Approach A — Metrics-forward:** "How is my account doing?" A dashboard of numbers.
- **Approach B — Action-forward:** "What needs my attention right now?" A triage inbox.
- **Approach C — Hybrid command center:** attention items first, then a compact activity+metrics strip, onboarding when relevant.

---

## Approach A — Metrics-forward dashboard

Structure: stat cards on top, per-widget usage table, recent content activity feed. Onboarding checklist sits at top when incomplete (it's mandatory regardless of approach).

### A @ 360px

```
┌──────────────────────────────┐
│ Overview                     │
│                              │
│ ┌──────────────────────────┐ │
│ │ ⚠ Checkout Notices is at │ │
│ │ its spending cap and is  │ │
│ │ hidden from visitors.    │ │
│ │ [Review billing]         │ │
│ └──────────────────────────┘ │
│                              │
│ ┌──────────────────────────┐ │
│ │ Views this month         │ │
│ │ 9,602                    │ │
│ │ of $25.00 cap ≈ 83% used │ │
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ Total views (all time)   │ │
│ │ 41,387                   │ │
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ Widgets                  │ │
│ │ 3         2 live · 1 draft│ │
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ Announcements            │ │
│ │ 8         4 published    │ │
│ └──────────────────────────┘ │
│                              │
│ Per-widget views  [Analytics→]│
│ ┌──────────────────────────┐ │
│ │ Homepage Banner  ████ 9,214│ │
│ │ Checkout Notices █    388  │ │
│ │ Wholesale Portal      0    │ │
│ └──────────────────────────┘ │
│                              │
│ Recent activity              │
│ ┌──────────────────────────┐ │
│ │ ● Edited "Summer hours…" │ │
│ │   Homepage Banner · 2h   │ │
│ │ ○ Draft "New: sourdough…"│ │
│ │   Homepage Banner · 5h   │ │
│ │ ● Published "Card proc…" │ │
│ │   Checkout Notices · 1d  │ │
│ │         [View all →]     │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

### A @ 768px

```
┌────────────────────────────────────────────────────────────────┐
│ Overview                                                       │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ ⚠ Checkout Notices is restricted — spending cap reached.   │ │
│ │   It is hidden from visitors.        [Review billing]      │ │
│ └────────────────────────────────────────────────────────────┘ │
│                                                                │
│ ┌───────────────────┐ ┌───────────────────┐ ┌───────────────┐  │
│ │ Views this month  │ │ Total views       │ │ Announcements │  │
│ │ 9,602             │ │ 41,387            │ │ 8             │  │
│ │ 83% of cap used   │ │ all time          │ │ 4 published   │  │
│ └───────────────────┘ └───────────────────┘ └───────────────┘  │
│                                                                │
│ ┌──────────────────────────────┐ ┌───────────────────────────┐ │
│ │ Per-widget views             │ │ Recent activity           │ │
│ │ Homepage Banner  █████ 9,214 │ │ ● "Summer hours…" edited  │ │
│ │ Checkout Notices █     388   │ │   Homepage Banner · 2h    │ │
│ │ Wholesale Portal       0     │ │ ○ "New: sourdough…" draft │ │
│ │              [Analytics →]   │ │   Homepage Banner · 5h    │ │
│ └──────────────────────────────┘ │ ● "Card processor…" live  │ │
│                                  │   Checkout Notices · 1d   │ │
│                                  │        [View all →]       │ │
│                                  └───────────────────────────┘ │
└────────────────────────────────────────────────────────────────┘
```

### A @ 1280px

```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ Overview                                                                                 │
│ ┌──────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ ⚠ Checkout Notices is restricted — spending cap reached.        [Review billing]     │ │
│ └──────────────────────────────────────────────────────────────────────────────────────┘ │
│                                                                                          │
│ ┌────────────────────┐ ┌────────────────────┐ ┌────────────────────┐ ┌────────────────┐  │
│ │ Views this month   │ │ Total views        │ │ Widgets            │ │ Announcements  │  │
│ │ 9,602              │ │ 41,387             │ │ 3                  │ │ 8              │  │
│ │ ████████░░ 83% cap │ │ all time           │ │ 2 live · 1 draft   │ │ 4 published    │  │
│ └────────────────────┘ └────────────────────┘ └────────────────────┘ └────────────────┘  │
│                                                                                          │
│ ┌─────────────────────────────────────────────┐ ┌──────────────────────────────────────┐ │
│ │ Per-widget views               [Analytics →]│ │ Recent activity                      │ │
│ │                                             │ │ ● "Summer hours start June 1" edited │ │
│ │ Homepage Banner    ███████████████  9,214   │ │   in Homepage Banner · 2h ago        │ │
│ │ Checkout Notices   ██                 388 ⚠ │ │ ○ "New: sourdough subscriptions"     │ │
│ │ Wholesale Portal   ·                    0   │ │   draft saved in Homepage Banner· 5h │ │
│ │                                             │ │ ● "Card processor maintenance" live  │ │
│ │                                             │ │   in Checkout Notices · 1d ago       │ │
│ │                                             │ │ ○ "Wholesale pricing update" draft   │ │
│ │                                             │ │   in Wholesale Portal · 4d ago       │ │
│ │                                             │ │                          [View all →]│ │
│ └─────────────────────────────────────────────┘ └──────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

### A @ 1920px

Same as 1280 but three columns: stats row stretches to 4-across (unchanged), then per-widget views / recent activity / **widget health** columns side by side.

```
│ ┌──────────── stats row, 4 across, max-width capped ~1400px centered ─────────────────┐ │
│ ┌──────────────────────┐ ┌──────────────────────┐ ┌──────────────────────┐             │
│ │ Per-widget views     │ │ Recent activity      │ │ Widget health        │             │
│ │ (bars as above)      │ │ (feed as above)      │ │ Homepage Banner  ●live│            │
│ │                      │ │                      │ │ Checkout Notices ⚠cap │            │
│ │                      │ │                      │ │ Wholesale Portal ○draft            │
│ │                      │ │                      │ └──────────────────────┘             │
```

**Critique of A:** the numbers are thin and duplicated from `/analytics`. "Total views all time" is a vanity metric. The page answers "how am I doing" but not "what should I do next" — the user must decode the numbers into actions themselves. The activity feed is the most useful part and it's below the fold on mobile. The 1920 layout invents a "widget health" column that is really an attention list in disguise — evidence that the action-forward model wants to exist anyway.

---

## Approach B — Action-forward ("needs your attention")

Structure: the page is a prioritized queue. No stat cards. Everything on the page is a thing the user can act on, ordered by urgency. When nothing needs attention, the page says so and shows a small "all clear" state plus shortcuts.

### B @ 360px

```
┌──────────────────────────────┐
│ Overview                     │
│                              │
│ Needs attention          3   │
│ ┌──────────────────────────┐ │
│ │ ⚠ Widget hidden at cap   │ │
│ │ Checkout Notices stopped │ │
│ │ serving 2d ago.          │ │
│ │ [Raise cap] [Dismiss]    │ │
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ ○ 3 unpublished drafts   │ │
│ │ "New: sourdough subscr…" │ │
│ │ +2 more                  │ │
│ │ [Review drafts]          │ │
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ ○ Wholesale Portal never │ │
│ │ installed — no embed     │ │
│ │ serve recorded yet.      │ │
│ │ [Finish setup →]         │ │
│ └──────────────────────────┘ │
│                              │
│ Recently edited              │
│ ┌──────────────────────────┐ │
│ │ Summer hours start June… │ │
│ │ Homepage Banner · live   │ │
│ │ edited 2h ago     [Edit] │ │
│ ├──────────────────────────┤ │
│ │ Card processor mainten…  │ │
│ │ Checkout Notices · live  │ │
│ │ edited 1d ago     [Edit] │ │
│ ├──────────────────────────┤ │
│ │ New: sourdough subscri…  │ │
│ │ Homepage Banner · draft  │ │
│ │ edited 5h ago     [Edit] │ │
│ │      [All content →]     │ │
│ └──────────────────────────┘ │
│                              │
│ ┌──────────────────────────┐ │
│ │ This month: 9,602 views  │ │
│ │ ████████░░ 83% of cap    │ │
│ │          [Analytics →]   │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

### B @ 768px

```
┌────────────────────────────────────────────────────────────────┐
│ Overview                                                       │
│                                                                │
│ Needs attention                                            3   │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ ⚠ │ Checkout Notices is hidden — spending cap reached 2d   │ │
│ │   │ ago. Visitors see nothing.   [Raise cap]   [Dismiss]   │ │
│ ├───┼────────────────────────────────────────────────────────┤ │
│ │ ○ │ 3 drafts unpublished — oldest is "Wholesale pricing    │ │
│ │   │ update" (4d).                       [Review drafts]    │ │
│ ├───┼────────────────────────────────────────────────────────┤ │
│ │ ○ │ Wholesale Portal has never served — embed not yet      │ │
│ │   │ verified.                            [Finish setup →]  │ │
│ └───┴────────────────────────────────────────────────────────┘ │
│                                                                │
│ ┌───────────────────────────────┐ ┌──────────────────────────┐ │
│ │ Recently edited               │ │ This month               │ │
│ │ Summer hours start…  live  2h │ │ 9,602 views              │ │
│ │ Card processor…      live  1d │ │ ████████░░ 83% of cap    │ │
│ │ New: sourdough…      draft 5h │ │                          │ │
│ │ Wholesale pricing…   draft 4d │ │ Homepage Banner  9,214   │ │
│ │         [All content →]       │ │ Checkout Notices   388 ⚠ │ │
│ │                               │ │ Wholesale Portal     0   │ │
│ │                               │ │         [Analytics →]    │ │
│ └───────────────────────────────┘ └──────────────────────────┘ │
└────────────────────────────────────────────────────────────────┘
```

### B @ 1280px

```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ Overview                                                                                 │
│                                                                                          │
│ Needs attention                                                                        3 │
│ ┌──────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ ⚠ Checkout Notices is hidden — spending cap reached 2 days ago. Visitors see         │ │
│ │   nothing on your checkout page.                    [Raise cap]        [Dismiss]     │ │
│ │ ○ 3 drafts waiting to be published — oldest is "Wholesale pricing update" (4 days).  │ │
│ │                                                                 [Review drafts]      │ │
│ │ ○ Wholesale Portal has never served content — the embed hasn't been verified yet.    │ │
│ │                                                                 [Finish setup →]     │ │
│ └──────────────────────────────────────────────────────────────────────────────────────┘ │
│                                                                                          │
│ ┌──────────────────────────────────────────────────────┐ ┌─────────────────────────────┐ │
│ │ Recently edited                       [All content →]│ │ This month                  │ │
│ │ ┌──────────────────────────────────────────────────┐ │ │ 9,602 views · 83% of cap    │ │
│ │ │ Summer hours start June 1        ● live      2h  │ │ │ ████████████████░░░░        │ │
│ │ │ Homepage Banner                              Edit│ │ │                             │ │
│ │ ├──────────────────────────────────────────────────┤ │ │ Homepage Banner     9,214   │ │
│ │ │ Card processor maintenance       ● live      1d  │ │ │ Checkout Notices      388 ⚠ │ │
│ │ │ Checkout Notices                             Edit│ │ │ Wholesale Portal          0 │ │
│ │ ├──────────────────────────────────────────────────┤ │ │                             │ │
│ │ │ New: sourdough subscriptions     ○ draft     5h  │ │ │            [Analytics →]    │ │
│ │ │ Homepage Banner                              Edit│ │ └─────────────────────────────┘ │
│ │ ├──────────────────────────────────────────────────┤ │                                 │
│ │ │ Wholesale pricing update         ○ draft     4d  │ │                                 │
│ │ │ Wholesale Portal                             Edit│ │                                 │
│ │ └──────────────────────────────────────────────────┘ │                                 │
│ └──────────────────────────────────────────────────────┘                                 │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

### B @ 1920px

Same skeleton as 1280; attention list stays full-width on top (it's the point of the page), the two columns gain breathing room, content column shows 6 rows instead of 4. Optional third column with "This month" + "Quick actions":

```
│ ┌──────────────────────────┐ ┌──────────────────────────┐ ┌──────────────────────────┐ │
│ │ Recently edited (6 rows) │ │ This month               │ │ Quick actions            │ │
│ │                          │ │ 9,602 views · 83% cap    │ │ [+ New announcement]     │ │
│ │                          │ │ per-widget breakdown     │ │ [+ New widget]           │ │
│ │                          │ │         [Analytics →]    │ │ [View embed codes]       │ │
│ └──────────────────────────┘ └──────────────────────────┘ └──────────────────────────┘ │
```

**Critique of B:** this is the strongest answer to "what is this page FOR" — it has a point of view. Risks: (1) a healthy account sees an empty "needs attention" section, which must be designed as a positive all-clear rather than a void; (2) "attention" requires care not to cry wolf — a draft is not always a problem, so items need a dismiss and sensible defaults (e.g. only surface drafts older than N days, or just count them quietly); (3) quick actions at 1920 are helpful but "New widget" is rare — don't overweight it.

---

## Approach C — Hybrid command center

Structure: onboarding (first-run) or attention strip (established) at top; a compact 4-stat strip; then a two-column body of content activity + widget status. Essentially "A's body with B's head", deliberately keeping each half shallow.

### C @ 360px

```
┌──────────────────────────────┐
│ Overview         [+ Create]  │
│                              │
│ ┌──────────────────────────┐ │
│ │ ⚠ Checkout Notices is    │ │
│ │ hidden — cap reached.    │ │
│ │              [Billing →] │ │
│ └──────────────────────────┘ │
│                              │
│ ┌─────────┐ ┌─────────┐      │
│ │ 9,602   │ │ 83%     │      │
│ │ views   │ │ of cap  │      │
│ │ /month  │ │ used    │      │
│ └─────────┘ └─────────┘      │
│ ┌─────────┐ ┌─────────┐      │
│ │ 3       │ │ 8       │      │
│ │ widgets │ │ items   │      │
│ │ 2 live  │ │ 4 live  │      │
│ └─────────┘ └─────────┘      │
│                              │
│ Recent content   [All →]     │
│ ┌──────────────────────────┐ │
│ │ ● Summer hours…     2h   │ │
│ │ ○ New: sourdough…   5h   │ │
│ │ ● Card processor…   1d   │ │
│ └──────────────────────────┘ │
│                              │
│ Your widgets     [All →]     │
│ ┌──────────────────────────┐ │
│ │ Homepage Banner   ● live │ │
│ │ 9,214 views this month   │ │
│ ├──────────────────────────┤ │
│ │ Checkout Notices  ⚠ cap  │ │
│ │ hidden from visitors     │ │
│ ├──────────────────────────┤ │
│ │ Wholesale Portal  ○ draft│ │
│ │ not yet installed        │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

### C @ 768px

```
┌────────────────────────────────────────────────────────────────┐
│ Overview                                          [+ Create]   │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ ⚠ Checkout Notices is hidden — spending cap reached. [Billing →]│
│ └────────────────────────────────────────────────────────────┘ │
│ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌───────────┐  │
│ │ 9,602       │ │ 83% of cap  │ │ 3 widgets   │ │ 8 items   │  │
│ │ views/month │ │ ████████░░  │ │ 2 live      │ │ 4 live    │  │
│ └─────────────┘ └─────────────┘ └─────────────┘ └───────────┘  │
│ ┌──────────────────────────────┐ ┌───────────────────────────┐ │
│ │ Recent content     [All →]   │ │ Your widgets     [All →]  │ │
│ │ ● Summer hours…         2h   │ │ Homepage Banner    ● live │ │
│ │   Homepage Banner            │ │ 9,214 views/mo            │ │
│ │ ○ New: sourdough…       5h   │ │ Checkout Notices   ⚠ cap  │ │
│ │   Homepage Banner            │ │ hidden from visitors      │ │
│ │ ● Card processor…       1d   │ │ Wholesale Portal ○ draft  │ │
│ │   Checkout Notices           │ │ not yet installed         │ │
│ └──────────────────────────────┘ └───────────────────────────┘ │
└────────────────────────────────────────────────────────────────┘
```

### C @ 1280px

```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ Overview                                                                    [+ Create]   │
│ ┌──────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ ⚠ Checkout Notices is hidden — spending cap reached 2 days ago.       [Billing →]    │ │
│ └──────────────────────────────────────────────────────────────────────────────────────┘ │
│ ┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐      │
│ │ 9,602            │ │ 83% of cap       │ │ 3 widgets        │ │ 8 announcements  │      │
│ │ views this month │ │ ████████████░░░░ │ │ 2 live · 1 draft │ │ 4 published      │      │
│ └──────────────────┘ └──────────────────┘ └──────────────────┘ └──────────────────┘      │
│                                                                                          │
│ ┌────────────────────────────────────────────────────┐ ┌───────────────────────────────┐ │
│ │ Recent content                        [All content →]│ │ Your widgets      [Widgets →]│ │
│ │ ┌────────────────────────────────────────────────┐ │ │ ┌───────────────────────────┐ │ │
│ │ │ ● Summer hours start June 1                2h  │ │ │ │ Homepage Banner    ● live │ │ │
│ │ │   Homepage Banner                       Edit → │ │ │ │ 9,214 views this month    │ │ │
│ │ ├────────────────────────────────────────────────┤ │ │ ├───────────────────────────┤ │ │
│ │ │ ○ New: sourdough subscriptions             5h  │ │ │ │ Checkout Notices   ⚠ cap  │ │ │
│ │ │   Homepage Banner · draft                 Edit →│ │ │ │ Hidden — cap reached 2d   │ │ │
│ │ ├────────────────────────────────────────────────┤ │ │ │ ago          [Billing →]  │ │ │
│ │ │ ● Card processor maintenance               1d  │ │ │ ├───────────────────────────┤ │ │
│ │ │   Checkout Notices                        Edit →│ │ │ │ Wholesale Portal ○ draft  │ │ │
│ │ ├────────────────────────────────────────────────┤ │ │ │ Embed not verified        │ │ │
│ │ │ ○ Wholesale pricing update                 4d  │ │ │ │            [Finish setup →│ │ │
│ │ │   Wholesale Portal · draft                Edit →│ │ │ └───────────────────────────┘ │ │
│ │ └────────────────────────────────────────────────┘ │ │ └───────────────────────────────┘ │
│ └────────────────────────────────────────────────────┘                                     │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

### C @ 1920px

```
┌────────────────────────────────────────────────────────────────────────────────────────────────────┐
│ Overview                                                                              [+ Create]   │
│ · attention strip, full width ·                                                                      │
│ · stat strip, 4 across ·                                                                             │
│ ┌────────────────────────────┐ ┌────────────────────────────┐ ┌────────────────────────────┐         │
│ │ Recent content (6 rows)    │ │ Your widgets (cards)       │ │ This month                 │         │
│ │                            │ │                            │ │ mini per-widget breakdown, │         │
│ │                            │ │                            │ │ link to analytics          │         │
│ └────────────────────────────┘ └────────────────────────────┘ └────────────────────────────┘         │
```

**Critique of C:** the most flexible but the least opinionated — the risk of a "bit of everything, master of nothing" page. Its success depends entirely on ruthless depth control: stats stay one line, activity rows stay one-line, widget cards stay three lines. If discipline holds, it is genuinely the best of both. Note that C's attention strip is weaker than B's triage list — only ONE item shows. That may be a feature (focus) or a bug (hidden problems); see recommendation.

---

## First-run empty state (brand-new account, no widgets) — CRITICAL

This is the activation moment. It is _not_ an empty state in the conventional sense; it is the product's onboarding spine. It should look intentional and welcoming, not like a broken page. All three approaches converge here because there is nothing to measure, no attention items, no activity. The differences are minor, so one design serves all three.

The existing 5-step checklist (create widget → publish → copy embed → install → verify) drives the content. Key improvements over the current implementation:

1. **Lead with step 1 as a hero action**, not a checklist item buried among five. The checklist shows the path; the hero gets them onto it.
2. **Progressive disclosure:** only the current step is expanded with its action (copy embed code inline, install guide, verify button). Completed steps collapse to a checkmark line. This already exists in `OnboardingChecklist` and should be preserved — it's good.
3. **Order question:** publishing content is step 2 today but a user can't verify anything until the embed is installed — consider allowing either order for steps 2–4 (they're independent). Out of scope here, but flag for onboarding design pass.

### First-run @ 360px

```
┌──────────────────────────────┐
│                              │
│   Welcome to AnnounceIt      │
│   Update your website from   │
│   your phone — without       │
│   touching your website.     │
│                              │
│ ┌──────────────────────────┐ │
│ │                          │ │
│ │   [+ Create your first   │ │
│ │       widget]            │ │
│ │                          │ │
│ │   Takes about 2 minutes  │ │
│ └──────────────────────────┘ │
│                              │
│ Your setup journey           │
│ ┌──────────────────────────┐ │
│ │ 1 ○ Create a widget      │ │
│ │   ← you are here         │ │
│ │ 2 ○ Publish content      │ │
│ │ 3 ○ Copy the embed code  │ │
│ │ 4 ○ Install on your site │ │
│ │ 5 ○ Confirm it's live    │ │
│ └──────────────────────────┘ │
│                              │
│ ···························· │
│ (nothing else on the page —  │
│  no stats, no empty feeds)   │
└──────────────────────────────┘
```

### First-run @ 1280px — mid-journey variation (steps 1–2 done, on step 3)

```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ Overview                                                                                 │
│                                                                                          │
│ ┌──────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ Get your first widget live                                       Step 3 of 5         │ │
│ │ ████████████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░                        │ │
│ │                                                                                      │ │
│ │ ✓ Create a widget — Homepage Banner                                                  │ │
│ │ ✓ Publish your first announcement — "Summer hours start June 1"                      │ │
│ │                                                                                      │ │
│ │ ● Copy the embed code                                              ← current step    │ │
│ │   ┌────────────────────────────────────────────────────────────────────┐             │ │
│ │   │ <script src="https://cdn.announceit.app/embed.js"                  │             │ │
│ │   │   data-widget="wdg_8x2k…" async></script>              [Copy ⧉]    │             │ │
│ │   └────────────────────────────────────────────────────────────────────┘             │ │
│ │   Paste this before </body> on every page where the widget should appear.            │ │
│ │                                                                                      │ │
│ │ ○ Install it on your website                                                         │ │
│ │ ○ Confirm the first browser serve                                                    │ │
│ └──────────────────────────────────────────────────────────────────────────────────────┘ │
│                                                                                          │
│ ┌──────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ While you're here: your draft "New: sourdough subscriptions" is waiting.  [Review →] │ │
│ └──────────────────────────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

### First-run: what NOT to show

```
┌──────────────────────────────┐
│ ✗ DO NOT render:             │
│                              │
│ ┌─────────┐ ┌─────────┐      │
│ │ 0       │ │ 0       │      │  ← zero stat cards make the
│ │ views   │ │ widgets │      │    product look dead
│ └─────────┘ └─────────┘      │
│                              │
│ No recent activity yet       │  ← empty-state-of-an-empty-state;
│ [Create your first widget]   │    redundant with the checklist
│                              │
└──────────────────────────────┘
```

Until step 5 completes, the checklist IS the page. Stats/activity/widgets sections mount only after first serve (or are suppressed with a single collapsible "skip ahead" link for impatient returning users).

---

# PART 2 — CONTENT PAGE

## Design questions recap

- How is owning-widget context shown per item?
- Draft vs published visual states ("draft" language, not "unpublished")
- Sorting: recently edited is the natural default for a management surface
- Filtering: by widget, by status; search if volume justifies it
- Editing flow: dialog vs dedicated view
- Mobile degradation

## Approach A — Unified table with filter bar

One table, all widgets, sortable columns, chip/select filters, row-click to edit.

### A @ 1280px

```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ Content                                                                     [+ Create]   │
│ Manage announcements across all of your widgets.                                         │
│                                                                                          │
│ ┌──────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ [🔍 Search…        ]  Widget: [All widgets ▾]  Status: [All ▾]      Sort: [Edited ▾] │ │
│ └──────────────────────────────────────────────────────────────────────────────────────┘ │
│                                                                                          │
│ ┌──────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ TITLE                              WIDGET             STATUS    EDITED      ···      │ │
│ │──────────────────────────────────────────────────────────────────────────────────────│ │
│ │ Summer hours start June 1          Homepage Banner    ● Live    2h ago       ⋮       │ │
│ │ New: sourdough subscriptions       Homepage Banner    ○ Draft   5h ago       ⋮       │ │
│ │ Card processor maintenance         Checkout Notices   ● Live    1d ago       ⋮       │ │
│ │ We're closed July 4th              Homepage Banner    ● Live    3d ago       ⋮       │ │
│ │ Wholesale pricing update           Wholesale Portal   ○ Draft   4d ago       ⋮       │ │
│ │ Holiday pre-orders open soon       Wholesale Portal   ○ Draft   4d ago       ⋮       │ │
│ │ Welcome to the portal              Wholesale Portal   ● Live    1w ago       ⋮       │ │
│ │ Free delivery over $40             Homepage Banner    ● Live    2w ago       ⋮       │ │
│ └──────────────────────────────────────────────────────────────────────────────────────┘ │
│ 8 announcements                                                                          │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

Row click opens the edit dialog (unchanged from today). `⋮` menu: Edit, Duplicate?, Delete. Widget cell links to the widget's content tab. Status filter chips could replace the select at desktop width:

```
│ Widget: [All widgets ▾]   Status: ( All ) ( Live ) ( Draft )   Sort: [Recently edited ▾] │
```

### A @ 768px

Same table minus the WIDGET column — widget context moves into a second line under the title. Sort control collapses into the filter row.

```
│ TITLE / WIDGET                            STATUS    EDITED   ··· │
│──────────────────────────────────────────────────────────────────│
│ Summer hours start June 1                 ● Live    2h ago    ⋮  │
│ Homepage Banner                                                │   ← caption line
```

### A @ 360px — table degrades to stacked rows (cards-in-table-clothing)

```
┌──────────────────────────────┐
│ Content          [+ Create]  │
│ ┌──────────────────────────┐ │
│ │ [🔍 Search…]             │ │
│ │ [All widgets ▾] [All ▾]  │ │
│ └──────────────────────────┘ │
│ ┌──────────────────────────┐ │
│ │ Summer hours start June 1│ │
│ │ Homepage Banner          │ │
│ │ ● Live · edited 2h ago   │ │
│ │                    ⋮     │ │
│ ├──────────────────────────┤ │
│ │ New: sourdough subscrip… │ │
│ │ Homepage Banner          │ │
│ │ ○ Draft · edited 5h ago  │ │
│ │                    ⋮     │ │
│ ├──────────────────────────┤ │
│ │ Card processor maintena… │ │
│ │ Checkout Notices         │ │
│ │ ● Live · edited 1d ago   │ │
│ │                    ⋮     │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```

### A @ 1920px

Table same as 1280, centered max-width ~1100px. Optionally adds a CONTENT-preview column (first ~60 chars of body) since width allows:

```
│ TITLE                       CONTENT PREVIEW                WIDGET          STATUS  EDITED  ··· │
```

**Critique of A:** best scannability at volume, best sort/filter ergonomics, natural home for the missing Table primitive that the whole overhaul needs anyway. Weaknesses: announcement bodies are multi-line prose — a table cell can't preview content well, so users identify rows by title alone (fine if titles are good); mobile rows lose the content preview entirely. Editing in a dialog means the table is a thin shell around a modal workflow.

---

## Approach B — Grouped-by-widget sections

Content organized under widget headers. Each section is a mini-list with its own per-widget add button and collapse.

### B @ 1280px

```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ Content                                                                     [+ Create]   │
│                                                                                          │
│ Status: ( All ) ( Live ) ( Draft )                              Sort: [Recently edited ▾]│
│                                                                                          │
│ ┌──────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ ▾ Homepage Banner                                              ● live · 9,214 views/mo│ │
│ │   4 announcements · 3 live                                              [+ Add]      │ │
│ │──────────────────────────────────────────────────────────────────────────────────────│ │
│ │   ● Summer hours start June 1                                    edited 2h ago  ⋮    │ │
│ │     Extended hours through the summer season. We're open until…                      │ │
│ │   ○ New: sourdough subscriptions                                 edited 5h ago  ⋮    │ │
│ │     Weekly sourdough deliveries, pause anytime. Sign up…                             │ │
│ │   ● We're closed July 4th                                        edited 3d ago  ⋮    │ │
│ │   ● Free delivery over $40                                       edited 2w ago  ⋮    │ │
│ └──────────────────────────────────────────────────────────────────────────────────────┘ │
│ ┌──────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ ▾ Checkout Notices                                             ⚠ hidden — cap reached│ │
│ │   1 announcement · 1 live                                                           │ │
│ │──────────────────────────────────────────────────────────────────────────────────────│ │
│ │   ● Card processor maintenance                                 edited 1d ago  ⋮    │ │
│ │     Card payments offline Sunday 2–4am for processor…                                │ │
│ └──────────────────────────────────────────────────────────────────────────────────────┘ │
│ ┌──────────────────────────────────────────────────────────────────────────────────────┐ │
│ │ ▾ Wholesale Portal                                              ○ draft · not live   │ │
│ │   3 announcements · 1 live · 2 drafts                             [+ Add]            │ │
│ │──────────────────────────────────────────────────────────────────────────────────────│ │
│ │   ○ Wholesale pricing update                                   edited 4d ago  ⋮    │ │
│ │   ○ Holiday pre-orders open soon                               edited 4d ago  ⋮    │ │
│ │   ● Welcome to the portal                                      edited 1w ago  ⋮    │ │
│ └──────────────────────────────────────────────────────────────────────────────────────┘ │
```

### B @ 360px

```
┌──────────────────────────────┐
│ Content          [+ Create]  │
│ ( All ) ( Live ) ( Draft )   │
│                              │
│ ▾ Homepage Banner    ● live  │
│ ┌──────────────────────────┐ │
│ │ ● Summer hours start J…  │ │
│ │   edited 2h ago      ⋮   │ │
│ ├──────────────────────────┤ │
│ │ ○ New: sourdough subsc…  │ │
│ │   edited 5h ago      ⋮   │ │
│ ├──────────────────────────┤ │
│ │ ● We're closed July 4th  │ │
│ │   edited 3d ago      ⋮   │ │
│ ├──────────────────────────┤ │
│ │ ● Free delivery over $40 │ │
│ │   edited 2w ago      ⋮   │ │
│ ├──────────────────────────┤ │
│ │            [+ Add here]  │ │
│ └──────────────────────────┘ │
│                              │
│ ▾ Checkout Notices   ⚠ cap   │
│ ┌──────────────────────────┐ │
│ │ ● Card processor mainte… │ │
│ │   edited 1d ago      ⋮   │ │
│ └──────────────────────────┘ │
│                              │
│ ▸ Wholesale Portal   ○ draft │  ← collapsed
└──────────────────────────────┘
```

768px ≈ 1280px with narrower rows; 1920px could go two-column of widget sections:

```
│ ┌──── Homepage Banner ────┐ ┌──── Checkout Notices ───┐ │
│ │ (section list)          │ │ (section list)          │ │
│ └─────────────────────────┘ └─────────────────────────┘ │
│ ┌──── Wholesale Portal ───┐                             │
```

**Critique of B:** widget context is intrinsic — no repeated widget column, and the widget header is a natural place for health status (cap warning, draft state) and a contextual "+ Add". But it fights cross-widget workflows: sorting "recently edited across everything" is impossible, filtering by status fragments the groups, and with many widgets the page becomes a scroll farm. Two-line rows with content previews are nicer than table rows for prose content. Collapse state is more UI to manage. Best when the mental model is "widgets are separate destinations"; worst when the user thinks "where was that thing I edited yesterday?"

---

## Approach C — Unified list + dedicated editor panel (master-detail)

The list is a one-line-per-item unified index (like A's mobile rows everywhere), but selecting an item opens an editor _in context_: a side panel on desktop, a full-screen sub-route on mobile. Editing is the primary act of this page, so it gets real space instead of a cramped dialog.

### C @ 1280px — item selected, editor docked right

```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ Content                                                                                  │
│                                                                                          │
│ [🔍 Search…        ]  [All widgets ▾]  ( All )( Live )( Draft )      [+ Create]          │
│                                                                                          │
│ ┌─────────────────────────────────────────┐ ┌──────────────────────────────────────────┐ │
│ │ ● Summer hours start June 1         2h  │ │ Edit announcement                     ✕  │ │
│ │   Homepage Banner                       │ │ in Homepage Banner                       │ │
│ │                                         │ │                                          │ │
│ │▓▓ New: sourdough subscriptions      5h ▓│ │ Title                                    │ │
│ │▓▓ Homepage Banner · draft             ▓▓│ │ ┌──────────────────────────────────────┐ │ │
│ │                                         │ │ │ New: sourdough subscriptions         │ │ │
│ │ ● Card processor maintenance        1d  │ │ └──────────────────────────────────────┘ │ │
│ │   Checkout Notices                      │ │                                          │ │
│ │                                         │ │ Content                                  │ │
│ │ ● We're closed July 4th             3d  │ │ ┌──────────────────────────────────────┐ │ │
│ │   Homepage Banner                       │ │ │ Weekly sourdough deliveries, pause   │ │ │
│ │                                         │ │ │ anytime. Sign up for…                │ │ │
│ │ ○ Wholesale pricing update          4d  │ │ │                                      │ │ │
│ │   Wholesale Portal · draft              │ │ │                                      │ │ │
│ │                                         │ │ └──────────────────────────────────────┘ │ │
│ │ ○ Holiday pre-orders open soon      4d  │ │                                          │ │
│ │   Wholesale Portal · draft              │ │ ┌──────────────────────────────────────┐ │ │
│ │                                         │ │ │ ● Published ○ Save as draft          │ │ │
│ │ ● Welcome to the portal             1w  │ │ │ Display order: [ 2 ]                 │ │ │
│ │   Wholesale Portal                      │ │ └──────────────────────────────────────┘ │ │
│ │                                         │ │                                          │ │
│ │ ● Free delivery over $40            2w  │ │        [Delete]      [Publish changes]   │ │
│ │   Homepage Banner                       │ │                                          │ │
│ └─────────────────────────────────────────┘ └──────────────────────────────────────────┘ │
```

### C @ 360px — two states (list / editor full-screen)

```
List state:                        Editor state (route: /content/:id):
┌──────────────────────────────┐   ┌──────────────────────────────┐
│ Content          [+ Create]  │   │ ← Summer hours start June 1  │
│ [🔍 Search…]                 │   │ in Homepage Banner           │
│ [All widgets▾] (All)(L)(D)   │   │                              │
│ ┌──────────────────────────┐ │   │ Title                        │
│ │ ● Summer hours start J…  │ │   │ ┌──────────────────────────┐ │
│ │   Homepage Banner · 2h   │ │   │ │ Summer hours start June 1│ │
│ ├──────────────────────────┤ │   │ └──────────────────────────┘ │
│ │ ○ New: sourdough subscr… │ │   │                              │
│ │   Homepage Banner · 5h   │ │   │ Content                      │
│ ├──────────────────────────┤ │   │ ┌──────────────────────────┐ │
│ │ ● Card processor mainte… │ │   │ │ Extended hours through…  │ │
│ │   Checkout Notices · 1d  │ │   │ │                          │ │
│ ├──────────────────────────┤ │   │ └──────────────────────────┘ │
│ │ ● We're closed July 4th  │ │   │                              │
│ │   Homepage Banner · 3d   │ │   │ [● Published ○ Draft]        │
│ ├──────────────────────────┤ │   │ Display order: [ 1 ]         │
│ │ ○ Wholesale pricing upd… │ │   │                              │
│ │   Wholesale Portal · 4d  │ │   │ ┌──────────────────────────┐ │
│ └──────────────────────────┘ │   │ │     [Publish changes]      │ │
│                              │   │ └──────────────────────────┘ │
│                              │   │ [Delete announcement]        │
└──────────────────────────────┘   └──────────────────────────────┘
```

### C @ 768px

Editor opens as a bottom sheet / large dialog over the list (list too narrow to split at this width, or split 40/60 — both defensible; recommend overlay since the editor benefits from width).

### C @ 1920px

Three-pane potential: list | editor | live preview of how the announcement renders in the widget (stretch goal — preview is technically a runtime render; flag as Phase 2).

```
│ ┌──── list (fixed 320px) ────┐ ┌──── editor ────┐ ┌──── widget preview (stretch) ────┐ │
```

**Critique of C:** the most editorially ambitious — treats content as the primary work and gives the editor dignity. URL-addressable editor (`/content/:id`) enables deep links from overview attention items and notifications. Costs: most implementation work (routing, panel state, responsive split); selection state adds complexity (what does the panel show when nothing is selected — a "pick something" pane can feel empty); the one-line list rows sacrifice the content preview that helps identify announcements. The dialog already exists and works, so this is an upgrade in experience, not a fix.

---

## Content page empty states

### No widgets yet (all approaches) @ 360px

```
┌──────────────────────────────┐
│ Content                      │
│                              │
│        ┌────────┐            │
│        │  (il)  │            │
│        └────────┘            │
│                              │
│   Content needs somewhere    │
│   to live.                   │
│                              │
│   Announcements are          │
│   published into widgets.    │
│   Create your first widget   │
│   to get started.            │
│                              │
│   ┌──────────────────────┐   │
│   │  [+ Create a widget] │   │
│   └──────────────────────┘   │
│                              │
│   or [follow the setup       │
│   checklist →]  (link to /)  │
└──────────────────────────────┘
```

### Widgets exist, no content yet @ 360px

```
┌──────────────────────────────┐
│ Content          [+ Create]  │  ← create button still visible!
│                              │
│   Nothing published yet.     │
│                              │
│   Your widgets are ready —   │
│   write your first           │
│   announcement and it        │
│   appears here.              │
│                              │
│   ┌──────────────────────┐   │
│   │ [+ Create your first │   │
│   │    announcement]     │   │
│   └──────────────────────┘   │
└──────────────────────────────┘
```

### Filtered-to-zero @ inline (all approaches)

```
│ ┌────────────────────────────────────────────────────────────┐ │
│ │  No drafts match these filters.     [Clear filters]        │ │
│ └────────────────────────────────────────────────────────────┘ │
```

Note: filtered-to-zero must look different from truly-empty — the user did this to themselves and needs a one-click way back.

---

# PART 3 — PRIMITIVES: REUSED VS NEW

## Reused as-is (from `packages/ui`)

| Primitive | Where |
| --- | --- |
| Button, Badge, EmptyState, Dialog, Select, Input, Textarea, Switch, FormField | both surfaces |
| Checklist / ChecklistItem | overview first-run |
| AlertBanner | restricted/cap warning, load errors |
| CopyButton | embed code in onboarding |
| Skeleton | loading states for stat cards, table rows |
| StatusMessage | mutation feedback (or replaced by toast — see below) |
| cardVariants / cn | section containers |

## Promoted from app code into `packages/ui`

| Primitive | Current location | Notes |
| --- | --- | --- |
| **StatCard** | `analytics/MetricCard.tsx` | promote mostly as-is; add optional progress-bar slot for cap usage |
| **DropdownMenu** | app `KebabMenu` | needed for row `⋮` actions everywhere |
| **ConfirmButton** (two-step) | `components/ConfirmButton.tsx` | already shared-ish; formalize |

## New primitives needed

| Primitive | Used by | Priority | Notes |
| --- | --- | --- | --- |
| **Table** | content A, widgets page (other designer) | P0 — shared need | sortable headers, row click, responsive row-stacking mode; one implementation serves both pages |
| **FilterChips / SegmentedFilter** | content status filter, widgets page | P0 | `( All )( Live )( Draft )` — accessible radiogroup semantics, not buttons-in-a-div |
| **SearchInput** | content, widgets | P1 | debounced, clear button, `role="search"` |
| **AttentionItem / AlertRow** | overview B/C attention strip | P1 | severity icon + message + actions + dismiss; AlertBanner is close but dismissible-list composition is new |
| **ActivityRow / FeedItem** | overview recent activity | P1 | icon/title/context/timestamp composition |
| **RelativeTime** | everywhere ("2h ago") | P0 — trivial | tiny but should be one implementation |
| **Sheet / SidePanel** | content C editor | P2 — only if C chosen | dialog variant docked right, focus-trapped |
| **ProgressBar** (usage meter) | overview cap stat, billing | P1 | thin, token-driven |
| **EmptyState illustration slot** | both | P2 | current EmptyState is text-only; even a simple geometric placeholder elevates first-run |
| **Toast** (mutation feedback) | both | P2 | StatusMessage-in-page is easy to miss after scroll; consider but don't block on it |

---

# PART 4 — COMPARISON & RECOMMENDATIONS

## Overview comparison

| Criterion | A: Metrics | B: Action | C: Hybrid |
| --- | --- | --- | --- |
| Answers "what is this page for" | Weakly — it's a lesser `/analytics` | Strongly — a point of view | Adequately |
| Activation (first-run) | Same for all — checklist dominates | Same | Same |
| Value for a healthy mature account | Low — vanity numbers, no action | Low-Med — all-clear + shortcuts | Med — always something useful |
| Value when something is wrong | Buries it in numbers | Maximum — it's the headline | Good — one banner, but only one |
| Implementation cost | Low — all data exists | Med — needs attention-derivation logic + dismissals | Med |
| Risk | Redundant with analytics; dead page | Crying wolf; empty-state design critical | Mushy compromise |
| Mobile fit | Fine | Excellent — queue is naturally vertical | Fine |

**Attention-item derivation (needed for B, useful for C):** pure function over already-loaded data — `(widgets, announcements, usage, role map) → AttentionItem[]`. Items: cap-restricted widget; never-served widget older than N days; drafts count; past-due billing. Each: severity, message, one primary action, dismissible. Dismissals persist server-side eventually, localStorage acceptable in v1.

## Content comparison

| Criterion | A: Table | B: Grouped | C: Master-detail |
| --- | --- | --- | --- |
| Cross-widget scanning | Excellent | Poor | Excellent |
| Widget context per item | Column/line — adequate | Intrinsic — best | Second line — adequate |
| Scales to 100 items / 10 widgets | Yes — sort/filter/search built for it | No — scroll farm | Yes |
| Scales DOWN to 3 items | Looks sparse but fine | Looks best at small scale | Fine |
| Mobile degradation | Stacked rows — good | Naturally good | Two-screen flow — good |
| Editing experience | Dialog (status quo) | Dialog (status quo) | Best — editor gets real space |
| Implementation cost | Med — needs Table primitive (needed anyway) | Low-Med | High — routing, panel, selection state |
| Fits multi-type future (events etc.) | Type column or tab — yes | Groups within groups — awkward | Yes |

## Recommendations

### Overview: **C's skeleton with B's brain** — hybrid, but the attention system is the headline

1. **First-run (checklist incomplete): the checklist IS the page.** Hero action + collapsed journey + nothing else. This is the single highest-leverage screen in the product; do not dilute it with zero-stat cards. (Adopt from any approach — they converge.)
2. **Established account: attention strip first** — but use B's _full triage list_, not C's single banner. Multiple simultaneous problems (cap + drafts + uninstalled widget) are exactly the moments users need the dashboard most. Cap it at ~4 items with a "2 more" overflow. When empty, render a one-line all-clear ("Everything is live and serving · 9,602 views this month →") rather than a void — the all-clear doubles as the metrics teaser.
3. **Then B's body:** recently-edited content list (the single most useful recurring element across all approaches) + compact month-usage panel. Skip the four-card vanity stat row — "9,602 views, 83% of cap" is the only stat with decision value, and per-widget breakdown belongs to `/analytics`. This keeps the page shallow and fast, honoring the existing "avoid chatty API usage" constraint: everything is derivable from the two queries the page already makes plus the analytics summary.
4. Rename "Unpublished" → **"Draft"** everywhere. Same boolean, correct mental model.

### Content: **A (unified table/filter list) now, designed so C's editor can replace the dialog later**

1. **Unified list beats grouping** because the page's entire reason to exist is cross-widget. If users wanted per-widget grouping they'd use the widget's own Content tab, which already exists. Grouping (B) duplicates that tab at account scale and actively sabotages cross-widget sort/filter. The grouped view's one genuinely good idea — widget health context — is better carried into the table as a ⚠ marker on the widget cell.
2. **Sort default: recently edited.** It's a management surface; "what I touched last" is the dominant re-entry query.
3. **Filters: widget select + status segmented chips + search input.** Search is cheap to add and matters once accounts have volume; include it.
4. **Editing: keep the dialog for now** (it exists, it's shared with the widget tab, it's fine), but design the list row-click and the create/edit routes so a master-detail panel can replace it without reworking the list. Defer C's editor panel to a Phase 2 polish pass alongside the live-preview stretch goal. If the dialog's size becomes a pain point during mockups, promote C earlier.
5. **Two-line rows even on desktop** (title line + widget · status · edited line) rather than strict columns if the Table primitive's responsive mode makes it easy — announcements are prose, and the extra line costs little.

### IA challenge: does Content deserve a top-level page?

**Yes — but barely, and the reason is instructive.** Arguments to kill it: content is editable inside each widget's Content tab; the overview's recently-edited list covers the "get me back to the thing" case; the sidebar is leaner without it. But killing it strands three real workflows: (1) drafts triage across widgets — "show me everything unpublished anywhere" has no other home; (2) collaborator reality — a user who is editor on 3 widgets they don't own has no natural per-widget entry point, the cross-widget list _is_ their product; (3) the multi-widget-type future (events, changelog) where cross-type content management is a stated platform goal in the product direction. So: **keep the page, but reposition the relationship** — Overview is for _returning to_ work (recency + attention), Content is for _sweeping_ work (filtering, auditing, bulk review). Never duplicate the full list on Overview; the overview's 4–6 recently-edited rows always deep-link into `/content` (and, once routes exist, into `/content/:id` editor state). If those two surfaces ever grow to overlap substantially, that's the signal to merge them — revisit when a second widget type ships.

### Cross-surface consistency notes for the other designers

- Status language must match the widgets table: `● Live / ○ Draft / ⚠ Restricted` for widgets; `● Live / ○ Draft` for announcements. One Badge tone mapping, shared.
- `⋮` row menus, Table primitive, FilterChips, SearchInput, RelativeTime are shared needs — coordinate ownership of the primitives, not just the pages.
- The cap/restricted warning appears on overview (attention), content (widget cell marker), and presumably billing — same copy and same icon everywhere.
