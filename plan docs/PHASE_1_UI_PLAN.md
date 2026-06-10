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
Home
Content
Widgets
Analytics
Billing
Account
```

Phase 1 may hide or limit destinations that are not fully built yet, but should preserve the same top-level structure where practical.

## Mobile Navigation

Phase 1 should support this mobile navigation model:

```text
Home
Content
Widgets
Account
```

Analytics and Billing may be nested under Account on smaller screens.

---

# Phase 1 Route Model

Phase 1 should establish stable route families for the dashboard.

Suggested route groups:

```text
/
/home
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

The exact URL naming may vary, but the route model should preserve:

* A dashboard home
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
* Home
* Content
* Widgets
* Analytics
* Billing
* Account

Within widgets, every widget should fit the same conceptual structure even if not every section is equally complete in Phase 1:

* Content
* Design
* Analytics
* Sharing
* Settings

This shared structure is required so later widget types can reuse the same page model.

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

# Phase 1 Home Page

## Purpose

Provide immediate access to announcement publishing and recent announcement-related activity.

## Required Phase 1 Content

Home should prioritize:

* Primary create action
* Recent announcement activity
* Recently updated widgets
* Billing warnings when relevant
* Collaboration or invitation events if available

## Primary Action

The primary action may use either of these labels:

* `Create Content`
* `New Announcement`

If `Create Content` is used, the underlying flow should still be Phase 1 announcement-only.

## Phase 1 Constraint

The layout should preserve the same structure intended for cross-widget recent activity later, even though only announcement activity is shown now.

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

Allow users to manage announcement widgets and access widget-specific sections.

## Required Behaviors

Support:

* Create widget
* Edit widget
* Delete widget
* Clone widget
* Share widget

## Widget List Requirements

Each widget card or row should preserve the long-term structure and make it easy to enter:

* Content
* Design
* Analytics
* Sharing
* Settings

Phase 1 may visually downplay sections that are lighter-weight, but should not introduce a different structural model.

---

# Phase 1 Widget Detail

## Required Tabs

Each announcement widget should fit within this tab model:

```text
Content
Design
Analytics
Sharing
Settings
```

## Expectations by Tab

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
