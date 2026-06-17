# PHASE_1_UI_IMPLEMENTATION_BRIEF.md

# Purpose

This brief is the compact handoff document for the Phase 1 UI rewrite.

It does not replace the full planning documents. It summarizes the implementation decisions that UI agents must follow so work can be split across feature files without drifting.

Use this file when assigning agents to UI rewrite work.

# Required reading

Every UI implementation agent must read:

- `plan docs/00_PROJECT_SUMMARY.MD`
- `plan docs/01_ARCHITECTURE.MD`
- `plan docs/PHASE_1_MVP.md`
- `plan docs/PHASE_1_UI_PLAN.md`
- `plan docs/UI_DESIGN.md`
- `plan docs/PHASE_1_BUILD_PLAN.md`
- This brief

Designer agents must also read:

- `plan docs/suggestions/Widget Designer.md`

Agents must read related feature docs when their work touches permissions, runtime rendering, billing, analytics, content, or sharing.

# Core UI decisions

## Canonical landing route

`/overview` is the canonical signed-in landing route.

Required behavior:

- `/` redirects to `/overview`.
- `/home` redirects to `/overview` for compatibility.
- User-facing labels use `Overview`, not `Home`.
- Existing `HomePage` code should become `OverviewPage` when touched.

## Dashboard shell

Desktop must use a dashboard-style left navigation rail.

Desktop navigation order:

```text
Overview
Widgets
Content
Analytics
Billing
Account
```

Mobile must use bottom navigation.

Mobile navigation order:

```text
Overview
Widgets
Content
Account
```

Analytics and Billing may be reachable from Account on smaller screens.

The top bar is reserved for page title, page-level primary action, account menu, search when useful, and compact status indicators.

## Widget detail structure

Every widget detail page uses the same generic section model:

```text
Overview
Content
Design
Analytics
Sharing
Settings
```

Required routing:

- `/widgets/:widgetId` redirects to `/widgets/:widgetId/overview`.
- `/widgets/:widgetId/overview` renders a lightweight widget Overview tab.
- Other sections keep their existing route families.

Do not create announcement-specific section names.

## Widget card action model

Widget cards must be mobile-first, long-name safe, and generic across widget types.

Visible primary card actions:

- `Publish`
- `Design`

Secondary or destructive actions go in a kebab menu:

- Clone
- Copy embed code
- Settings or Details
- Delete

Cards should not show every widget-detail tab as inline quick links by default.

`Publish` in Phase 1 may route to content creation or the widget Content tab. It should preserve the future meaning of publishing content to that widget.

`Design` opens the designer or routes to the Design tab.

## Widget designer Basics tab

The Widget Designer must include a `Basics` tab.

Required fields/actions:

- Widget name editable field
- Widget type read-only
- Optional embed/copy entry point if simple to support

Rename belongs in the designer `Basics` tab.

Settings may keep rename temporarily during Phase 1, but the designer must support rename.

## Designer persistence boundary

The designer uses local draft state.

Required behavior:

- Load current widget/design data once when opening.
- Do not call the server on each control change.
- Save is the explicit persistence boundary.
- Discard is the explicit cancel boundary.
- Closing or discarding with unsaved changes must require confirmation.
- Design and Code editors update the same local draft.
- Preview updates from local draft state.

If the designer edits both widget name and config, Save must persist both as one user action from the UI perspective.

## Long widget names

All rewritten surfaces must be tested or reviewed with long widget names.

Use names like:

```text
Main Website Announcements for the Downtown Summer Events Program and Emergency Weather Updates
```

Required behavior:

- Names wrap or truncate safely.
- Toolbars do not break.
- Card actions remain reachable.
- Designer Save/Discard remains reachable.
- Inputs reject whitespace-only names.

# API usage constraints

## Overview page

Overview must minimize API usage.

Preferred behavior:

- Use one account summary payload when available.
- Populate cards from summary data or already-loaded widget summaries.
- Avoid one request per widget for overview rendering.
- Show recent activity only if available without an additional expensive query.

Billing usage must be server/Stripe-sourced and must not be inferred from dashboard analytics.

## Widget cards and detail overview

Widget cards and widget Overview should avoid expensive per-card fan-out calls.

Prefer data already available from widget list, widget detail load, or a small summary hook.

## Designer

Designer must not call APIs while the user changes controls.

Only explicit Save persists changes.

# Agent work packages

## UI-A: Dashboard shell and route model

Primary ownership:

- `apps/dashboard/src/components/AppShell.*`
- `apps/dashboard/src/routing/*`
- `apps/dashboard/src/pages/OverviewPage.*`
- route and shell tests

Tasks:

- Add `/overview` as canonical route.
- Redirect `/` and `/home` to `/overview`.
- Replace user-facing `Home` labels with `Overview`.
- Implement desktop left rail.
- Preserve mobile bottom nav.
- Preserve auth/session behavior.
- Update routing tests.

Do not rewrite feature page bodies beyond what is required for shell integration.

## UI-B: Widgets Home and widget cards

Primary ownership:

- `apps/dashboard/src/pages/WidgetsPage.*`
- `apps/dashboard/src/widgets/WidgetCard.*`
- widget card tests
- create widget wizard copy related to appearance/design entry point

Tasks:

- Convert cards to the planned action model.
- Show `Publish` and `Design` as primary visible actions.
- Move clone/copy embed/settings/delete into a kebab menu.
- Remove stale `Design coming soon` messaging from the creation wizard.
- Keep per-tier cap behavior and permission gates.
- Add or update long-name tests.

Do not change widget CRUD data-access contracts unless required by the card actions.

## UI-C: Widget detail overview and tabs

Primary ownership:

- `apps/dashboard/src/pages/widget/WidgetDetailLayout.*`
- new widget `OverviewTab.*`
- widget detail route tests

Tasks:

- Add `Overview` to the widget-detail tab model.
- Redirect widget detail index to `overview`.
- Implement lightweight widget Overview tab.
- Prefer existing widget data and low-cost summary data.
- Keep existing Content, Design, Analytics, Sharing, and Settings sections intact.

The Overview tab should include useful Phase 1 actions without creating future-phase workflows.

## UI-D: Widget Designer Basics tab and rename

Primary ownership:

- `apps/dashboard/src/widgets/designer/**`
- `apps/dashboard/src/pages/widget/DesignTab.*`
- designer tests
- widget API usage only if needed for save contract

Tasks:

- Add `Basics` designer tab.
- Add widget name draft state.
- Show widget type read-only.
- Validate non-empty, non-whitespace names.
- Persist name and config on explicit Save.
- Keep no-server-calls-during-editing behavior.
- Preserve unsaved-change confirmation.
- Add tests for rename, long names, Save, Discard, and save errors.

Coordinate with existing Settings rename. Keeping both rename entry points is acceptable in Phase 1.

## UI-E: Cleanup, tests, and stale references

Primary ownership:

- stale comments and docs touched by the UI rewrite
- tests impacted by route/nav/designer/card changes

Tasks:

- Search and update stale `Home`, `/home`, `DEFERRED`, and `Design coming soon` references.
- Update comments that still say the customizer is deferred.
- Update tests to match `Overview`, widget Overview, card actions, and designer Basics.
- Run the required checks.

Required checks:

```text
npm run typecheck
npm run lint
npm run test -- --run
```

If Python is used for scripts during implementation, also run the project-standard Python lint command for touched Python code.

# Implementation order

Recommended order:

1. UI-A Dashboard shell and route model
2. UI-B Widgets Home and widget cards
3. UI-C Widget detail overview and tabs
4. UI-D Widget Designer Basics tab and rename
5. UI-E Cleanup, tests, and stale references

UI-B and UI-C may overlap after UI-A if agents coordinate on the widget tab model.

UI-D should start after UI-A and after the designer agent has read `plan docs/suggestions/Widget Designer.md`.

UI-E should run last.

# Non-goals for this rewrite

Do not implement future widget types.

Do not add Blog, Changelog, Status, Newsletter, drafts, scheduled publishing, revision history, or realtime workflows.

Do not infer billable usage from analytics.

Do not create duplicate routing, permissions, billing, or widget configuration systems.

Do not convert the product into a website builder or CMS.

# Handoff rule

A feature file or work package defines primary ownership, not isolation.

Agents must stop and report when:

- A change requires editing a shared shell file outside their ownership.
- Two plan docs appear to conflict.
- A requested UI behavior appears out of Phase 1 scope.
- A low-API requirement cannot be met with the current data model.

# Acceptance summary

The UI rewrite is aligned when:

- `/overview` is canonical and user-facing labels say `Overview`.
- Desktop uses a left rail and mobile uses bottom nav.
- Widgets Home uses long-name-safe cards with `Publish`, `Design`, and kebab secondary actions.
- Widget details include an `Overview` tab.
- The designer has a `Basics` tab with rename.
- Designer edits remain local until explicit Save.
- Overview and widget summary surfaces avoid chatty API patterns.
- Tests are updated and passing.
