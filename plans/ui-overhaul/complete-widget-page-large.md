# Story: Widget page without tabs

- **Epic:** `plan:ui-overhaul`
- **Difficulty:** large
- **Priority:** P1
- **Depends on:** `plan:ui-primitives`, `plan:app-shell-rail`
- **Status note:** completed — the tab-shell file paths below are historical references to files this story removed.

## Goal

Replace the WidgetDetailLayout tab shell (removed) and its tab children with the owner-approved Layout 2 widget page: status line, toolbar, grouped announcements, and side preview.

## Scope

- Rework `apps/dashboard/src/routing/routes.tsx` so `/widgets/:id` is the management page; remove the nested tab layout and retire `OverviewTab.tsx` and `AnalyticsTab.tsx` rather than preserving parallel implementations.
- Header: widget name plus one plain-language status line (`● Live on domain · counts · views this month`), domain link, views link to account Analytics filtered to the widget, and the restricted warning variant linking to Billing.
- Toolbar in frequency order: Share with visible faces, Customize to `/widgets/:id/design`, and gear to `/widgets/:id/settings`; labels collapse to icons on phones while faces remain.
- Body: announcement list grouped Live now / Scheduled / Drafts / Ended (Ended collapsed), New announcement primary action, Edit plus one contextual verb and kebab per row. Reuse the data/editing logic in `ContentTab.tsx` and `apps/dashboard/src/content/` rather than duplicating mutations.
- Add the read-only "On your site now" live-content preview card at `≥1024px`, linked to Customize; drop it cleanly below that width.
- Implement the role degradation table in `plans/ui-overhaul/04-widget-detail.md`: hide Customize/gear/lifecycle affordances by role, render read-only lists or explanatory preview notes, and add the owner/access line for shared widgets when identity data is available.
- Implement loading skeletons, inline retry, empty state, restricted state, and definitive unavailable state exactly as the design doc specifies.
- Add permanent redirects: `overview|content|analytics` → `/widgets/:id`, `design` → `/widgets/:id/design`, `sharing` → `/widgets/:id?share=1`, `settings` → `/widgets/:id/settings`.

## Acceptance

- No widget-detail tab bar or `WIDGET_TABS` navigation remains; old tab URLs redirect permanently and valid deep links never 404 solely because of role.
- Owner, editor, announcement-manager, and viewer renders match the role table; hidden capabilities are absent from the DOM rather than disabled.
- Announcement create/edit/schedule/end/publish/delete behavior remains covered by existing integration tests or updated equivalents.
- `npm run verify` passes; update relevant dashboard tests plus `e2e/announcement-publishing.spec.ts` and any affected widget e2e selectors.
- Update `plans/features/ui-design-widgets.md` for the shipped page and redirect contract.

## Out of scope

The Share dialog internals, settings page sections, designer conversion, and guided setup mode are separate stories; this story only wires their entry points and redirects.

## Mockups

`widget.html`, `widget-member.html`, `widget-restricted.html`, `widget-empty.html`
