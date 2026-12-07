# Story: Overview and content refresh

- **Epic:** `plan:ui-overhaul`
- **Difficulty:** medium
- **Priority:** P1
- **Depends on:** `plan:ui-primitives`, `plan:widget-guided-setup`; pending-invitation attention items also depend on `plan:collaboration-inbox`

## Goal

Reposition Overview as attention triage and Content as the cross-widget sweeping surface, using the compact first-run checklist header rather than a marketing-style hero.

## Scope

- Rework `apps/dashboard/src/pages/OverviewPage.tsx`: first-run users get the compact action-first checklist header; its install/verify steps route into `/widgets/:id/setup` rather than duplicating snippets or verification UI.
- Established accounts get a needs-attention list first (cap/restricted widgets, never-served widgets, drafts, billing issues), capped around four items with overflow, then recently edited content and one compact usage panel.
- Add the positive one-line all-clear state when nothing needs attention; do not render a void or vanity stat-card row.
- Pending invitations appear as attention items with Accept/Decline only when the account-wide invitation data from `plan:collaboration-inbox` exists; that portion depends on `plan:collaboration-inbox` and must not be faked from widget-local data.
- Rework `apps/dashboard/src/pages/ContentPage.tsx` and `apps/dashboard/src/content/` presentation into the unified cross-widget list: recently-edited default sort, widget select, status segmented filters, search, draft language, per-row role-aware actions, and widget-health markers.
- Keep dialog-based editing through `AnnouncementEditorDialog.tsx` for now, but structure row click/create/edit state so a later master-detail editor can replace it without rewriting the list.
- Reuse `RelativeTime`, `Table`/row-list primitives, `FilterChips`, and canonical status language; preserve browser-local editor drafts.

## Acceptance

- Overview derives attention from already available account data without N+1 widget fetches, crying-wolf copy, or alarm when billing data is absent.
- The first-run checklist remains compact and action-first, relaxes serial publish/install ordering where facts allow, and deep-links install into guided setup.
- Content filters/search/sort are usable at 360px and desktop widths; empty, empty-result, unauthorized-row, and cross-widget draft states are explicit.
- "Unpublished" is removed from user-facing overview/content copy in favor of "Draft".
- Update overview/content unit and integration tests plus relevant e2e coverage in `e2e/announcement-publishing.spec.ts`; `npm run verify` passes.
- Update `plans/features/ui-design-core.md` and any affected widget wording in `plans/features/ui-design-widgets.md`.

## Mockups

`overview-first-run.html`, `overview-established.html`, `overview-allclear.html`, `overview-mobile.html`, `onboarding-create-inline.html`, `content-desktop.html`, `content-mobile.html`, `content-empty.html`, `content-emptyresults.html`, `sharing-overview-invite.html`
