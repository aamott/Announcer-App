# UI Overhaul — Direction

**Status: direction locked — owner-approved.** The per-surface explorations (01–07) were reviewed, decisions are ruled, and HTML mockups exist. The exploration docs remain as background; where they conflict with the decisions below, the decisions win. Sharing is decided in `08-sharing.md`.

## Cross-cutting decisions (affect everything)

1. **Shared primitives to build/promote first** (every surface depends on these): `Table` (P0), `SearchInput`, `DropdownMenu` (promote KebabMenu), `StatCard` (promote MetricCard), `FilterChips`/segmented control, `RelativeTime`, `UsageMeter`, `Sheet` (mobile filter sheet), `LinkTabs` adapter (route-driven tabs with WAI-ARIA keyboard pattern — the current Tabs primitive is state-based).
2. **Canonical status language**: `● Live / ○ Draft / ⚠ Restricted` everywhere; "spending cap" for money, "restricted" only for widget runtime state; enforcement is best-effort, never called guaranteed; billing-data-missing fails open visually.
3. **"Unpublished" → "Draft"** terminology everywhere.
4. **Verification state machine** (fresh/stale/verified) is owned by the widget's `EmbedVerificationStatus`; checklist and tables consume, never reimplement. Table badge definition: `firstServedAt == null && status == 'active'`.
5. Mobile breakpoint model: phone `<768`, tablet `768–1023`, desktop `1024–1439`, wide `1440+`. Content areas cap ~1400px at ultrawide.
6. **House style:** low-chrome, action-first — no marketing heroes, no repeated affordances, no stat tiles as heroes. The compact action-first checklist header on first-run Overview is the reference pattern (owner explicitly liked it).

## Per-surface direction — all decided

### 01 App shell — `01-app-shell.md` — DECIDED

Collapsible rail sidebar (264px expanded / 76px rail) + mobile bottom nav (Overview/Widgets/Content/Account), user menu top-right. The drill-in "current widget" sidebar section is **deferred** (decision point 5: approved) — build rail + bottom nav only; revisit drill-in only if users get lost.

### 02 Widgets page — `02-widgets-page.md` — DECIDED

Responsive hybrid (decision point 1: approved): real table ≥768px (Name/Status/Embed/Views/Updated, sortable, paginated at 25), stacked row-cards below 768. Search + filters up top, URL-synced. Bulk actions deferred. **Shared widgets appear in the same table** with an owner/access subline ("Maya Rivera's widget · you can manage announcements") — no separate hub.

### 03 Overview + Content — `03-overview-content.md` — DECIDED

Overview = attention triage ("what needs you") + recent content + compact usage. **First-run = the compact action-first checklist header** (owner explicitly liked it). Needs-attention **includes pending invitations** with Accept/Decline. Content = unified cross-widget list with filters, recently-edited default sort, stays a top-level page. Editing stays dialog-based now, rows/routes designed so master-detail can replace it later.

### 04 Widget page — `04-widget-detail.md` — DECIDED

**Layout 2 ("toolbar")** — supersedes the earlier 6→4 tab consolidation entirely. No tabs: status-line header, Share(faces)/Customize/⚙ toolbar, grouped announcement list body, side preview card. Full spec, capability map, role table, states, routes, and rejected alternatives: `04-widget-detail.md`.

### 05 Designer — `05-designer.md` — DECIDED

Dedicated full-screen **route** `/widgets/:id/design` (decision point 3: approved — not the spec'd modal), entered via the widget page's Customize button. **Page-context canvas** (your site behind the widget) is the default preview. Name/maxItems/restrictedMessage live in Settings, not the designer — the designer is design-only, one persistence call.

### 06 Billing + Account + Analytics — `06-billing-account-analytics.md` — DECIDED

Billing = cost-control console; account stays a real page and **gains a "Sharing" section** (pending invitations + widgets shared with me + Leave — see `08-sharing.md`); analytics = fixed ranges + dependency-free CSS bars + strong per-widget table, no chart library in v1. Decision point 4 **ruled: PAYG postponed to 1.1** — the launch model is flat tiers + hard caps, and already-built PAYG controls stay hidden until `plan:payg-execution-loop` makes them real.

### 07 Auth + Onboarding — `07-auth-onboarding.md` — DECIDED

Auth = keep minimal cards, invest in the states matrix. Onboarding: the **guided setup focus mode** (`/widgets/:id/setup`, platform-first) replaces the widget-page checklist and the separate install/verify pages — see `04-widget-detail.md`. First-run overview keeps the compact checklist. **Invite-driven signups skip owner onboarding** and land on the shared widget.

### 08 Sharing — `08-sharing.md` — DECIDED

Named email invitations, recipient-bound single-use links, plain-language capability roles, Share dialog from the widget toolbar, two-sided surfaces, `/invite/:token` review with explicit Accept/Decline. Full spec + backend gaps: `08-sharing.md`.

## Recommended sequencing

1. ~~Decision points resolved + spec updates in same commit~~ — **done** (this file, the specs in `plans/features/`, and the per-surface docs).
2. ~~HTML mockups of approved layouts~~ — **done/in progress** in `plans/ui-overhaul/mockup/`.
3. Epic + stories per plan-management: the epic `plan:ui-overhaul` will hold the stories. Suggested story order: a. Primitives (Table/SearchInput/DropdownMenu/chips/LinkTabs/meters) b. App shell (rail + bottom nav + user menu) c. Widgets table page d. Widget page (Layout 2) + guided setup mode e. Designer route migration f. Overview + Content g. Sharing surfaces + invite journey h. Billing/Account/Analytics i. Auth states matrix
4. `npm run verify` + dashboard build per story; update feature specs as stories land.

## Decisions

| # | Question | Owner ruling |
| --- | --- | --- |
| 1 | Widgets: hybrid table/cards vs spec's cards-default? | **Approved** — hybrid |
| 2 | Widget detail: consolidate 6→4 tabs? | **Superseded** by Layout 2 — no tabs at all |
| 3 | Designer: dedicated route vs spec'd full-screen modal? | **Approved** — route |
| 4 | PAYG spec inconsistency (1.1 vs already-shipped controls)? | **Ruled: postpone PAYG to 1.1** — flat tiers + hard caps at launch; PAYG controls hidden until the execution loop exists |
| 5 | Shell drill-in section: build or defer? | **Approved** — defer |
| 6 | Widget page layout | **Layout 2 (toolbar)** — status line, Share(faces)/Customize/⚙, grouped list, no tabs |
| 7 | Unverified-widget setup | **Guided setup focus mode**, platform-first, replaces checklist/install/verify pages |
| 8 | Sharing model | **Named email invitations**, recipient-bound single-use links, capability roles, Share dialog in toolbar, `/invite/:token` review, "Sharing" terminology |
