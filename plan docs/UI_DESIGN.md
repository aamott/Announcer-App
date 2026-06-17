# UI_DESIGN.md

# Notes
This document is end state. 

# UI Philosophy

AnnounceIt is optimized for publishing content to embeddable widgets, not configuring widgets.

Users are expected to:

* Publish content frequently
* Configure widgets occasionally

The dashboard should prioritize content creation, content management, and quick access to the user's widgets over widget customization.

Widgets are publishing destinations and delivery mechanisms.

Content is the product.

The UI must not assume that a user has only one widget or only one widget type.

A single account may have:

* Multiple widgets
* Multiple widgets of the same type
* Multiple widget types over time

Examples:

* Two announcement widgets for different websites
* A blog widget and a changelog widget for the same project
* A status widget for an operational page
* A newsletter widget in a later phase

Phase 1 may expose only announcement widgets, but the application shell, page model, card model, and route structure must remain widget-type agnostic.


---

# Document Intent

This document describes the end-state UI architecture for the full multi-widget platform and the phased implementation strategy used to reach it.

Future phase implementers should use this file to understand the intended final navigation, page model, and shared interaction patterns.

For any active phase, implement only the subset allowed by that phase document while preserving the structures that later phases will extend.

---

# Phase Delivery Strategy

The UI should be designed as a phased system with stable information architecture from the beginning.

Phase 1 should establish the shared navigation, route structure, component patterns, and data flows that later phases extend with minimal rewrites.

Phase 1 exists to validate architecture and workflows, not to optimize for the fastest monetization path or serve as the public launch.

The product is not planned for public deployment until Phase 3, when all widget types are implemented.

When a future capability is deferred, the Phase 1 interface should preserve the same page model and extension points where practical.

---

# Core Navigation

This section describes the end-state navigation model.

A given phase may hide destinations that are not yet implemented, but should avoid introducing a different navigation structure that would require later rewrites.

Desktop:

```text
Overview
Widgets
Content
Analytics
Billing
Account
```

Mobile:

```text
Overview
Widgets
Content
Account
```

Billing and Analytics may be nested under Account on smaller screens.

The first page may still use a `/home` route internally during implementation, but the user-facing label should be `Overview` when the page contains account health, usage summaries, overview stats, and recent widgets.

---

# Application Shell

Desktop should use a dashboard-style shell with a left navigation rail.

Recommended desktop structure:

```text
---------------------------------------------------------
| Sidebar      | Top bar                                |
|              |----------------------------------------|
| Overview     | Page content                           |
| Widgets      |                                        |
| Content      |                                        |
| Analytics    |                                        |
| Billing      |                                        |
| Account      |                                        |
---------------------------------------------------------
```

The sidebar may be collapsible, but the expanded state should be the default on desktop.

The top bar should be reserved for:

* Page title
* Page-specific primary action
* Search when useful
* Account menu
* Compact status indicators

Mobile should use an app-like shell with bottom navigation:

```text
--------------------------------
| Page title / actions          |
|                              |
| Page content                  |
|                              |
|------------------------------|
| Overview Widgets Content Me   |
--------------------------------
```

Mobile should prioritize touch targets, readable cards, and quick publishing actions. Avoid dense tables on mobile.

---

# Overview Page

Purpose:

Provide an account-level landing page with lightweight status, usage, and recent widget summaries.

In Phase 1, this page may show announcement-widget data only, but it must be structured as a multi-widget overview rather than an announcement-only dashboard.

Primary Action:

```text
+ New Widget
```

---

# Overview Layout

The layout example below shows the end-state model.

Phase 1 should keep the same structure while populating it with announcement-widget data only.

Desktop

```text
--------------------------------------------------
Overview

Billing usage
Plan, monthly usage, PAYG state, spending cap

Overview stats
Widgets, published items, monthly views, active embeds

Recent widgets
Most recently updated 3-5 widgets

Action needed
Billing warnings, missing embeds, pending invitations

Recent Activity
Only if available from the same summary payload

--------------------------------------------------
```

Mobile

```text
Overview

Billing usage card

Stats grid

Recent widgets
Card
Card
Card

Action needed

[ View all widgets ]

--------------------------------------------------
```

The long-term model displays content from all widget types.

In Phase 1, this section should display announcement-widget activity only while preserving the same layout pattern.

The Overview page should minimize API usage. Prefer a single summary payload that can populate all cards on the page. Frontend rollups may calculate display-only totals from the loaded summary data, but billing usage must remain server-sourced and must not be inferred from analytics counters.

Recommended summary shape:

```text
accountSummary
billingSummary
widgetSummaries[]
alerts[]
```

The Overview page should not perform one request per widget.

---
# Content Hub

The Content Hub is the primary workspace.

In Phase 1, it should center on announcement content while preserving the structure needed for additional widget types in later phases.

Purpose:

Allow users to view and manage published content across all widgets from one location.

The Content Hub should be widget-type aware but not widget-type locked. Each content row or card should identify:

* Content title
* Owning widget
* Widget type
* Published or updated timestamp
* Short summary or excerpt
* Allowed actions for the current role

---

# Content Hub Layout

The layout example below shows the end-state multi-widget model.

Phase 1 should use the same overall structure with announcement content only.

```text
--------------------------------------------------

 Content

 [+ Create Content]

 Filter:
 All Content

 Widget:
 All Widgets

--------------------------------------------------

 Announcement
 Main Website Announcements

 Summer Sale

--------------------------------------------------

 Changelog
 Product A Changelog

 Version 2.4.1

--------------------------------------------------

 Blog
 Engineering Blog

 New Release Overview

--------------------------------------------------
```

---

# Content Filters

The filtering model should be phased.

Phase 1 may expose only the subset supported by announcement content, while future states are added without changing the overall filter structure.

Filter by:

* Widget
* Widget Type
* Published
* Draft
* Scheduled
* Archived

Future support:

* Author
* Collaborator
* Date Range

---

# Content Creation Flow

Universal content creation flow.

Phase 1 implements the shared flow for announcement widgets first, then extends the same pattern to future widget types.

Step 1

Select Widget

```text
Main Website Announcements
Engineering Blog
Product Changelog
Service Status
```

Step 2

System loads editor based on widget type.

---

# Widget-Specific Editors

Announcement Widget

```text
Title
Content
```

Blog Widget

```text
Title
Body
Excerpt
```

Changelog Widget

```text
Version
Summary
Details
```

Status Widget

```text
Status
Message
```

Newsletter Widget

```text
Subject
Content
```

Only the announcement editor needs to be user-facing in Phase 1.

The remaining editor definitions describe the extension model for later phases.

All editors share the same workflow:

```text
Save Draft
Preview
Publish
```

---

# Widgets Page

Purpose:

Manage widget objects across all supported widget types.

The Widgets page is the primary place to find a widget, publish to it, customize it, copy its embed code, and open its detail view.

---

# Widgets Home

The Widgets Home should use responsive widget cards by default.

Mobile should always use cards.

Desktop should default to cards and may later add a dense list/table toggle if users commonly manage many widgets.

Do not make tables the only layout because table-first UI works poorly on mobile and makes widgets feel like database records instead of publishing destinations.

Recommended card behavior:

* Clicking the card body opens Widget Details
* `Publish` opens the content editor for that widget type
* `Design` opens the Widget Designer
* Kebab menu contains secondary and destructive actions
* Disabled actions must reflect role permissions without trusting the client as source of truth

Recommended card structure:

```text
 _______________________________
| Announcement              ⋮   |
| Main Website Updates          |
|                              |
| Active embed                  |
| 12 published · 2.4k views     |
| Last updated 2h ago           |
|                              |
| [ Publish ] [ Design ]        |
|______________________________|
```

Visible card actions:

* `Publish`
* `Design`

Kebab menu actions:

* View details
* Copy embed code
* Rename
* Clone
* Share
* Settings
* Delete

Delete must not be a primary visible card action. It belongs in the kebab menu with confirmation.

`Copy embed code` should be available from each widget's kebab menu and from Widget Details.

`Publish` should keep a generic label on the card, while the opened editor should use the widget-type-specific label:

* Announcement widget: new announcement
* Blog widget: new post
* Changelog widget: new changelog entry
* Status widget: new status update

Phase 1 should keep the same card structure while displaying announcement widgets only.

---

# Long Widget Names

All widget UI must handle long names gracefully.

Long widget names are expected because users may name widgets after projects, websites, clients, environments, or departments.

Required handling:

* Cards must allow names to wrap to at least two lines before truncating.
* Dense rows may truncate after one line, but must expose the full name via accessible title text or an equivalent tooltip.
* Headers should wrap names on mobile instead of shrinking text below readable size.
* Action buttons must not be pushed off-screen by long names.
* Kebab menus must remain reachable even when names are long.
* Widget type badges and status badges should not collide with names.
* The Widget Designer header should not rely on the full widget name fitting in the toolbar.
* Forms should allow long names but should communicate any backend character limit.
* Empty, whitespace-only, and duplicate-looking names should be handled intentionally.

Recommended card name behavior:

```text
Line 1: long widget name wraps naturally
Line 2: continues if needed
Line 3+: truncates with ellipsis or fades out
```

Do not design widget cards that only work with names like `My Widget`.

---

# Widget Detail Layout

Each widget should have a detail shell.

The Widget Details root page should provide a single-widget overview before the user enters deeper tabs.

Recommended sections:

* Identity and status
* Primary actions
* Statistics summary
* Published content summary
* Embed status
* Collaborator summary
* Small preview if cheap

Recommended header:

```text
Widget name
Widget type
Status

[ Publish ] [ Design ] [ Copy embed ] [ ... ]
```

The widget name must wrap on mobile and must not crowd out actions.

Each widget should also fit within this section model.

Phase 1 may expose only the subset needed for announcement widgets, but the information architecture should remain consistent across phases.

```text
Overview
Content
Design
Analytics
Sharing
Settings
```

Regardless of widget type.

This keeps the UI consistent as new widget types are added.

The Widget Details root page should minimize API usage. Prefer loading a compact widget summary first, then lazy-load heavier data only when a user opens a deeper section.

Recommended initial summary:

```text
widget identity
widget type
status
permission flags
basic stats
recent content summaries
embed status
collaborator count
design metadata
```

Do not fetch full content bodies, full analytics charts, full collaborator lists, or full design code just to render the Widget Details overview.

---

# Widget Creation Wizard

This wizard should keep the same overall structure across phases.

Phase 1 may expose Announcement as the only user-facing option while preserving the steps and extension points used by later widget types.

Step 1

Choose Widget Type

```text
Announcement
Blog
Changelog
Status
Newsletter
```

Step 2

Widget Name

```text
Main Website Announcements
Engineering Blog
Public Status
```

Step 3

Customize Appearance

Step 4

Copy Embed Code

Widget creation is expected to be infrequent.

Additional setup steps are acceptable.

---

# Widget Customizer

The Widget Customizer is a full-screen design workbench for a single widget.

It should be generic across widget types. The customizer edits the widget's display and operational basics, not the content items published through the widget.

Desktop

```text
-------------------------------------------

[ Device selector ] [ Design | Code ] [ Discard ] [ Save ]

Live Preview

Basics | Theme | Colors | Typography | Layout | CSS

Editor controls

-------------------------------------------
```

Mobile

```text
[ Device menu ] [ Mode menu ] [ ... ]

Live Preview

Basics
Theme
Colors
Typography
Layout
CSS
```

Preview remains visible whenever possible.

Recommended designer tabs:

* Basics
* Theme
* Colors
* Typography
* Layout
* CSS

The `Basics` tab should include:

* Widget name
* Widget type, usually read-only after creation
* Optional internal description if supported
* Embed status or copy embed entry point when appropriate

Design and Code modes should update the same draft state and update the preview live. Editing should avoid server calls until the user saves.

There should be explicit Save and Discard paths. If there is no X button, Discard must remain discoverable. Unsaved changes must be protected by confirmation before leaving.

The customizer toolbar must handle long widget names by not depending on the full name being visible in the toolbar.

---

# API Usage and Data Loading

UI design must account for operating cost.

General rule:

* Prefer one compact summary request per page over many per-card requests.
* Do not poll by default.
* Do not fetch full records when a summary is enough.
* Lazy-load heavy tab data only after the user opens the tab.
* Reuse already-loaded summary data for frontend-only display rollups.
* Cache safe summary responses where appropriate.

Frontend may calculate display-only values from already-loaded summaries:

* Total widget count
* Count by widget type
* Active embed count
* Recent widget ordering
* Published item totals shown for convenience
* Display-only monthly view totals

Frontend must not be treated as source of truth for:

* Permissions
* Billing usage
* PAYG charges
* Spending cap enforcement
* Ownership
* Security-sensitive visibility

Billing UI must respect Stripe as the billing source of truth.

---

# Future Widget Types

This section describes end-state extensibility requirements rather than immediate Phase 1 scope.

The UI must support additional widget types without requiring structural rewrites.

New widget types should integrate into:

* Content Hub
* Widgets Home
* Widget Creation Wizard

Without requiring navigation changes.

---

# Design Principle

Users publish content.

Users rarely configure widgets.

Optimize the interface for content creation and content management.

Do not optimize for widget configuration.







