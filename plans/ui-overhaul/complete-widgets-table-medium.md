# Story: Responsive widgets table

- **Epic:** `plan:ui-overhaul`
- **Difficulty:** medium
- **Priority:** P1
- **Depends on:** `plan:ui-primitives`

## Goal

Replace the cards-default `apps/dashboard/src/pages/WidgetsPage.tsx` presentation (and the old per-widget card component, now deleted) with the approved hybrid table and row-card list.

## Scope

- Build a real table at `≥768px` with Name / Status / Embed / Views / Updated, sortable columns, pagination at 25, and setup-incomplete rows pinned/tinted using `firstServedAt == null && status == 'active'`.
- Build purpose-built stacked row-cards below 768px; mobile card surfaces may be single links, while desktop row click remains the Name link only.
- Add URL-synced state for search, status/embed filters, sort, direction, and page (`q`, `status`, `embed`, `sort`, `dir`, `page`); omit default params and preserve browser back/forward.
- Mobile search stays visible; filters open in an instant-apply bottom `Sheet` (no separate Apply commit step), with active pills and clear-all affordance.
- Row actions surface Customize, Settings, and Share as the canonical navigation actions, with Finish setup first when applicable; keep existing copy/lifecycle/destructive operations only in the overflow where already supported and role-allowed.
- Preserve tier-cap creation behavior and deleted-widget exclusion. Views rollups load as a second pass and degrade to `–` without blocking the base table.
- Shared widgets stay in the same table. Render the owner/access subline only after account membership data with widget/owner names exists through `plan:collaboration-inbox`; until then show the plain-language role only, with no separate hub or fake owner names.

## Outcome

Implemented as scoped. Shared row model in `apps/dashboard/src/widgets/widgetListModel.ts` powers both `WidgetsTableView.tsx` (≥768px) and `WidgetCardsView.tsx` (<768px); URL state in `useWidgetListState.ts`; second-pass monthly-views rollup in `useWidgetViews.ts`; role-gated overflow menu in `WidgetRowMenu.tsx`; filter bar + instant-apply mobile Sheet + pills in `WidgetFilterBar.tsx`. `Table` primitive gained a `rowClassName` hook for the pinned warning tint. Old `WidgetCard` component and its test deleted.

Resolved deviations from mockups:

- The `⚠ Restricted` badge was dropped: restricted is a Stripe-owned billing overlay, not a lifecycle status, and the list has no billing-cap data source.
- Canonical row actions (Customize / Settings / Share / Finish setup) link to the currently real tabbed widget-detail routes (`/widgets/:id/overview` etc.); the end-state routes from the design spec do not exist yet.
- Views shows `–` only while the rollup is pending/unavailable; once loaded, a widget with no usage events shows `0`.

## Acceptance

- The same row model powers table and mobile cards; no card/grid fork duplicates filtering or lifecycle logic.
- Filter/search/sort/page state survives reloads and shared URLs; result counts and empty-result states are accurate.
- Canonical status language and factual embed copy are used; archived widgets remain findable and restricted state is not presented as a lifecycle status.
- Role-gated actions are hidden, never merely disabled, and client gating remains advisory.
- `npm run verify` passes; `plans/features/ui-design-widgets.md` updated for the implemented list behavior. Visual verification at 360/768/1280 via a temporary mock-data harness: correct responsive pivot, no horizontal overflow, pinned-row tint, instant-apply sheet, active pills.

## Mockups

`widgets-desktop.html`, `widgets-mobile.html`, `widgets-mobile-filtersheet.html`, `widgets-empty.html`, `widgets-emptyresults.html`, `sharing-widgets-table.html`, `sharing-widgets-table-mobile.html`
