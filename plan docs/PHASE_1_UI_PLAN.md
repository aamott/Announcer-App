# PHASE_1_UI_PLAN.md

# Purpose

This document defines the Phase 1 implementation subset of the UI.

It translates the end-state UI architecture in `UI_DESIGN.md` into the specific screens, navigation, states, and workflows that should be implemented during Phase 1.

Use this document when building the current UI.

Use `UI_DESIGN.md` to preserve the long-term structure that later phases will extend.

---

# Relationship to Other Documents

`00_PROJECT_SUMMARY.MD`

Defines the product direction and phase strategy.

`PHASE_1_MVP.md`

Defines the allowed product scope for Phase 1.

`UI_DESIGN.md`

Defines the end-state UI architecture for the full multi-widget platform.

This document exists to prevent Phase 1 from drifting in either direction:

* Too narrow, causing rewrites later
* Too broad, implementing future-phase UI early

---

# Phase 1 UI Intent

Phase 1 is an internal MVP.

Its purpose is to validate:

* Navigation structure
* Route structure
* Shared page shells
* Widget detail information architecture
* Permissions-aware UI behavior
* Announcement publishing workflows
* Widget configuration workflows
* Billing and analytics integration points

Phase 1 is not intended to be the public launch.

Phase 1 is not intended to optimize for the fastest monetization path.

Public deployment is planned for Phase 3 after the full widget system is implemented.

---

# Core Rule

Build the UI so later phases extend the same structure.

Do not create Phase 1-only navigation, page types, or route patterns that would need to be replaced in Phase 2 or Phase 3.

If a future feature is out of scope, hide it or leave the extension point inactive.

Do not redesign the information architecture to avoid temporarily unused space.

---

# Phase 1 Navigation

## Desktop Navigation

Phase 1 should support this dashboard navigation model:

```text
Overview
Widgets
Content
Analytics
Billing
Account
```

The desktop shell should use a dashboard-style left navigation rail. The sidebar may be collapsible, but the expanded state should be the default on desktop.

The top bar should be reserved for page title, page-specific primary action, search when useful, account menu, and compact status indicators.

## Mobile Navigation

Phase 1 should support this mobile navigation model:

```text
Overview
Widgets
Content
Account
```

Analytics and Billing may be nested under Account on smaller screens.

Mobile should use an app-like bottom navigation and avoid dense table-first screens.

---
# Phase 1 Route Model

Phase 1 should establish stable route families for the dashboard.

Suggested route groups:

```text
/
/overview
/content
/widgets
/widgets/:widgetId
/widgets/:widgetId/content
/widgets/:widgetId/design
/widgets/:widgetId/analytics
/widgets/:widgetId/sharing
/widgets/:widgetId/settings
/analytics
/billing
/account
```

The exact URL naming may vary, and `/home` may redirect to `/overview`, but the route model should preserve:

* An account overview landing page
* A content workspace
* A widget list
* A widget detail shell
* Consistent widget sub-sections
* Separate account and billing destinations

Do not create a route structure that assumes announcement widgets are the only widget type forever.

---
# Phase 1 Information Architecture

Phase 1 should implement the following application structure:

* Dashboard shell
* Overview
* Widgets
* Content
* Analytics
* Billing
* Account

The UI should be widget-type agnostic even though Phase 1 supports announcement widgets only.

Within widgets, every widget should fit the same conceptual structure even if not every section is equally complete in Phase 1:

* Overview
* Content
* Design
* Analytics
* Sharing
* Settings

This shared structure is required so later widget types can reuse the same page model.

Do not assume:

* Only one widget exists
* Only one widget type will ever exist
* Announcement-specific navigation should remain permanent
* A widget name will be short

---
# Phase 1 Supported Content Model

Phase 1 supports announcement content only.

The UI should still use names and structures that can expand into a broader content system later.

Examples:

* A `Content` page is preferred over an `Announcements` page if the implementation can remain clear.
* A shared editor shell is preferred over a one-off announcement-only page if it does not add unnecessary complexity.
* Widget detail tabs should remain generic rather than announcement-specific.

Do not expose Blog, Changelog, Status, or Newsletter workflows to users in Phase 1.

---

# Phase 1 Overview Page

## Purpose

Provide an account-level landing page with lightweight status, usage, and recent widget summaries.

The page should not be an announcement-only dashboard. It should show Phase 1 announcement-widget data through the same multi-widget layout that later phases will reuse.

## Required Phase 1 Content

Overview should prioritize:

* Billing usage summary
* Overview stats
* Recently updated widgets, limited to the most recent 3-5
* Action-needed alerts when relevant
* Collaboration or invitation events if available from the same summary payload
* Recent activity only if it is available without an additional expensive query

## Primary Actions

The page-level primary action should be:

```text
+ New Widget
```

Recent widget cards may expose contextual `Publish` and `Design` actions.

## Low-API Requirement

The Overview page should minimize API usage.

Prefer a single compact summary payload:

```text
accountSummary
billingSummary
widgetSummaries[]
alerts[]
```

The Overview page should not perform one request per widget.

Frontend may calculate display-only totals from already-loaded widget summaries:

* Total widgets
* Active embeds
* Published item count
* Recent widget ordering
* Display-only monthly view totals

Frontend must not be treated as source of truth for:

* Billing usage
* PAYG charges
* Spending cap enforcement
* Permissions
* Ownership

Billing usage must remain server-sourced and must not be inferred from dashboard analytics.

---
# Phase 1 Content Page

## Purpose

The Content page is the primary workspace in Phase 1.

In Phase 1, it functions as a centralized announcement management view across all announcement widgets.

## Required Behaviors

Support:

* Viewing announcement items across widgets
* Filtering by widget
* Creating new announcement content
* Editing existing announcement content
* Deleting announcement content if allowed by role
* Navigating into the owning widget when needed

## Phase 1 Filters

Safe Phase 1 filters:

* Widget
* Published state, if more than one state exists in implementation
* Date range, if implemented cleanly

Do not require Phase 1 support for:

* Draft
* Scheduled
* Archived
* Multi-widget-type filters

Those belong to later phases unless the underlying model already supports them without additional product scope.

---

# Phase 1 Content Creation Flow

## Flow

Phase 1 should support this workflow:

1. Select announcement widget
2. Open announcement editor
3. Preview changes if supported
4. Publish announcement

## Constraints

* The flow should preserve the same high-level structure later widget types will use.
* The UI may present announcement widget selection only.
* The system should not expose Blog, Changelog, Status, or Newsletter editors in Phase 1.
* Do not implement drafts or scheduled publishing.

---

# Phase 1 Announcement Editor

## Required Fields

At minimum:

* Title
* Content

## Optional Additions

If already supported by the Phase 1 data model without expanding scope:

* Basic publish controls
* Preview support
* Visibility or ordering controls

## Excluded

Do not add:

* Draft workflow
* Scheduled publishing workflow
* Revision history
* Widget-type-specific editor switching beyond announcements

---

# Phase 1 Widgets Page

## Purpose

Allow users to manage widgets and access widget-specific sections.

Phase 1 displays announcement widgets only, but the page should be structured as Widgets Home for all supported widget types.

## Required Behaviors

Support:

* Create widget
* Publish new content to a widget
* Open Widget Designer
* Rename widget
* Copy embed code
* Delete widget
* Clone widget
* Share widget
* Open Widget Details

## Recommended Layout

Use responsive widget cards by default.

* Mobile: cards only
* Desktop: cards by default, optional dense list/table toggle later

Do not make a table the only layout. Table-first UI works poorly on mobile and makes widgets feel like database records instead of publishing destinations.

## Widget Card Behavior

Each widget card should preserve the long-term structure and make it easy to enter widget-specific sections.

Click behavior:

* Card body opens Widget Details
* `Publish` opens the content editor for that widget type
* `Design` opens the Widget Designer
* Kebab menu contains secondary and destructive actions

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

## Card Content

Each card should show:

* Widget type badge
* Widget name
* Embed or setup status
* Published item count if available from summary data
* Monthly views if available from summary data
* Last updated timestamp if available from summary data
* Permission-aware actions

## Long Widget Names

Widget cards must handle long names gracefully.

Required behavior:

* Names wrap to at least two lines before truncating
* Action buttons stay reachable
* Kebab menu stays reachable
* Type and status badges do not collide with the name
* Full names are available via accessible title text or an equivalent tooltip when truncated

Do not design widget cards that only work with names like `My Widget`.

---
# Phase 1 Widget Detail

## Purpose

Display a single widget's details with minimal API usage.

The root widget detail page should answer:

* What is this widget?
* What type is it?
* Is it embedded or active?
* How is it performing at a summary level?
* What was recently published?
* What actions can the current user take?

## Required Sections

The Widget Details root page should include:

* Identity and status
* Primary actions
* Statistics summary
* Published content summary
* Embed status
* Collaborator summary if available from summary data
* Small preview if cheap

## Header Actions

Use the same action model as widget cards, with room for one extra visible action on larger screens:

```text
[ Publish ] [ Design ] [ Copy embed ] [ ... ]
```

On mobile, collapse lower-priority actions into the kebab menu if needed.

The widget name must wrap on mobile and must not push actions off-screen.

## Required Sections/Tabs

Each announcement widget should fit within this section model:

```text
Overview
Content
Design
Analytics
Sharing
Settings
```

### Overview

Show single-widget summary information and shortcuts into the other sections.

### Content

Manage announcements belonging to the widget.

### Design

Support theme selection, appearance settings, custom CSS, and live preview as defined by the Phase 1 MVP.

### Analytics

Expose Phase 1 analytics relevant to the widget.

Expected metrics:

* Total views
* Monthly views
* Widget views

### Sharing

Support collaborator management and invitations consistent with role permissions.

### Settings

Support widget-level operational settings that belong to Phase 1.

Examples may include:

* Widget name
* Basic configuration
* Embed code access
* Destructive actions such as delete

If a setting does not belong clearly in Design or Sharing, it should usually live here.

## Low-API Requirement

The Widget Details root page should load one compact widget summary first.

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

Lazy-load heavier data only when the user opens a deeper section.

---
# Phase 1 Permissions-Aware UI

The UI must reflect role boundaries without trusting the client as the source of truth.

## Viewer

Can:

* View widget data
* View analytics
* View announcements

Cannot:

* Modify content
* Modify design
* Modify sharing
* Modify billing

## Announcement Manager

Can:

* Create announcements
* Edit announcements
* Delete announcements

Cannot:

* Modify widget design or configuration unless separately allowed
* Manage billing
* Transfer ownership

## Editor

Can:

* Manage announcements
* Modify widget configuration
* Modify design settings

Cannot:

* Manage billing
* Transfer ownership

## Owner

Can:

* Perform all widget actions
* Manage collaborators
* Manage billing
* Transfer ownership

Phase 1 should hide, disable, or omit controls based on role where appropriate.

---

# Phase 1 Analytics UI

## Required Scope

Analytics should support the Phase 1 MVP only.

Support:

* Total views
* Monthly views
* Per-widget views

## Placement

Phase 1 may expose analytics in both:

* A top-level Analytics destination
* The widget-level Analytics tab

If both exist, they should feel structurally related rather than like separate systems.

---

# Phase 1 Billing UI

## Required Scope

Support the billing capabilities already defined for Phase 1:

* Subscription visibility
* PAYG visibility and controls
* Spending cap management
* Threshold billing-related status where appropriate
* Warning states

## Important Constraint

Billing UI should respect the rule that Stripe is the billing source of truth.

Do not imply that dashboard-calculated analytics are the source of billable usage.

---

# Phase 1 Account UI

Support the account and profile functionality needed for Phase 1.

Examples:

* Profile details
* Authentication-related account settings
* Linked authentication details if applicable
* Access to billing and analytics from mobile contexts if nested there

---

# Phase 1 Empty States

Every major Phase 1 surface should define empty states.

Required empty states include:

* No widgets yet
* No announcements yet
* No analytics data yet
* No collaborators yet
* No billing alerts

Empty states should guide the user toward the next useful action while preserving the same layout structure later phases will fill with richer data.

---

# Phase 1 System Feedback

The UI should include consistent feedback patterns for:

* Loading states
* Error states
* Success confirmations
* Permission denials
* Restricted billing states
* Destructive action confirmations

Do not add Phase 1-specific feedback patterns that would need to be replaced later.

---

# Phase 1 Exclusions

Do not implement UI flows for:

* Blog widgets
* Changelog widgets
* Status widgets
* Newsletter widgets
* Draft workflows
* Scheduled publishing
* Revision history
* Realtime collaboration UX

If an end-state screen example includes these concepts, treat it as architectural guidance only.

---

# Phase 1 Extension Points to Preserve

The implementation should preserve:

* Navigation space for future destinations
* A generic content-oriented information architecture
* Shared widget detail shells
* Generic tab naming
* Shared editor shell patterns where practical
* Role-aware UI gates
* Multi-widget assumptions

Do not assume:

* Only one widget exists
* Only one widget type will ever exist
* Announcement-specific navigation should remain permanent

---

# Implementation Decision Rules

When deciding between a faster Phase 1 shortcut and a reusable structure, prefer the reusable structure if it does not add major complexity.

Good Phase 1 decisions:

* Hiding future tabs instead of creating a separate widget detail layout
* Using generic route groups instead of announcement-only route names
* Preserving a content-first page model while showing announcement-only data

Bad Phase 1 decisions:

* Creating a separate announcement-only dashboard that must later be replaced
* Naming core routes and shells around a single widget type permanently
* Duplicating page structures for Phase 1 that later phases will discard

---

# Phase 1 Success Criteria

The Phase 1 UI is successful if a user can:

1. Sign up or sign in
2. Create an announcement widget
3. Configure its appearance
4. Copy the embed code
5. Publish an announcement
6. View announcement content in the dashboard
7. View widget analytics
8. Manage collaborators according to role
9. Access billing controls and warnings

While the implementation still preserves the navigation, route model, and page structure needed for later widget types.

---

# How Future Agents Should Use This Document

When implementing Phase 1:

* Use this file to decide what should actually be built now
* Use `UI_DESIGN.md` to preserve the intended long-term UI structure
* Use `PHASE_1_MVP.md` to confirm whether a feature is in or out of scope

If a future-phase concept appears in `UI_DESIGN.md` but is not allowed by `PHASE_1_MVP.md`, do not implement it in Phase 1.

Instead, preserve the structural extension point so it can be added later with minimal rewrites.
