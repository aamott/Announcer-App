# Story: Responsive widgets table

- **Epic:** `plan:ui-overhaul`
- **Difficulty:** medium
- **Priority:** P1
- **Depends on:** `plan:ui-primitives`

## Goal

Replace the cards-default `apps/dashboard/src/pages/WidgetsPage.tsx` / `apps/dashboard/src/widgets/WidgetCard.tsx` presentation with the approved hybrid table and row-card list.

## Scope

- Build a real table at `≥768px` with Name / Status / Embed / Views / Updated, sortable columns, pagination at 25, and setup-incomplete rows pinned/tinted using `firstServedAt == null && status == 'active'`.
- Build purpose-built stacked row-cards below 768px; mobile card surfaces may be single links, while desktop row click remains the Name link only.
- Add URL-synced state for search, status/embed filters, sort, direction, and page (`q`, `status`, `embed`, `sort`, `dir`, `page`); omit default params and preserve browser back/forward.
- Mobile search stays visible; filters open in an instant-apply bottom `Sheet` (no separate Apply commit step), with active pills and clear-all affordance.
- Row actions surface Customize, Settings, and Share as the canonical navigation actions, with Finish setup first when applicable; keep existing copy/lifecycle/destructive operations only in the overflow where already supported and role-allowed.
- Preserve tier-cap creation behavior and deleted-widget exclusion. Views rollups load as a second pass and degrade to `–` without blocking the base table.
- Shared widgets stay in the same table. Render the owner/access subline only after account membership data with widget/owner names exists through `plan:collaboration-inbox`; until then show the plain-language role only, with no separate hub or fake owner names.

## Acceptance

- The same row model powers table and mobile cards; no card/grid fork duplicates filtering or lifecycle logic.
- Filter/search/sort/page state survives reloads and shared URLs; result counts and empty-result states are accurate.
- Canonical status language and factual embed copy are used; archived widgets remain findable and restricted state is not presented as a lifecycle status.
- Role-gated actions are hidden, never merely disabled, and client gating remains advisory.
- Update `apps/dashboard/src/pages/WidgetsPage.test.tsx` and widget integration coverage; adjust relevant e2e selectors in `e2e/widget-creation.spec.ts` if needed.
- `npm run verify` passes. Update `plans/features/ui-design-widgets.md` for the implemented list behavior.

## Mockups

`widgets-desktop.html`, `widgets-mobile.html`, `widgets-mobile-filtersheet.html`, `widgets-empty.html`, `widgets-emptyresults.html`, `sharing-widgets-table.html`, `sharing-widgets-table-mobile.html`
