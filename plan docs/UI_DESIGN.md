# UI_DESIGN.md

# Notes
This document is end state. 

# UI Philosophy

AnnounceIt is optimized for publishing content, not configuring widgets.

Users are expected to:

* Publish content frequently
* Configure widgets occasionally

The dashboard should prioritize content creation and content management over widget customization.

Widgets are the delivery mechanism.

Content is the product.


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
Home
Content
Widgets
Analytics
Billing
Account
```

Mobile:

```text
Home
Content
Widgets
Account
```

Billing and Analytics may be nested under Account on smaller screens.

---

# Home Page

Purpose:

Provide immediate access to content creation and recent activity.

In Phase 1, this page should focus on announcement publishing and announcement activity while preserving the same layout model for future widget types.

Primary Action:

```text
+ Create Content
```

---

# Home Layout

The layout example below shows the end-state model.

Phase 1 should keep the same structure while populating it with announcement-focused content only.

Desktop

```text
--------------------------------------------------

 Create Content

 [+ New Content]

--------------------------------------------------

 Recent Activity

 Announcement:
 Summer Sale

 Blog:
 Product Launch

 Changelog:
 Version 2.4.1

 Status:
 Maintenance Complete

--------------------------------------------------
```

The long-term model displays content from all widget types.

In Phase 1, this section should display announcement activity only while preserving the same layout pattern.

---

# Content Hub

The Content Hub is the primary workspace.

In Phase 1, it should center on announcement content while preserving the structure needed for additional widget types in later phases.

Purpose:

Allow users to view and manage content across all widgets from one location.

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

Manage widget configuration.

Used less frequently than Content Hub.

---

# Widget Grid

The example below shows the end-state cross-widget model.

Phase 1 should keep the same card and tab structure while displaying announcement widgets only.

```text
--------------------------------------------------

 Main Website Announcements

 Type:
 Announcement

 [Content]
 [Design]
 [Analytics]
 [Sharing]

--------------------------------------------------

 Engineering Blog

 Type:
 Blog

 [Content]
 [Design]
 [Analytics]
 [Sharing]

--------------------------------------------------
```

---

# Widget Detail Layout

Each widget uses the same tabs.

Phase 1 may expose only the subset needed for announcement widgets, but the information architecture should remain consistent across phases.

```text
Content
Design
Analytics
Sharing
Settings
```

Regardless of widget type.

This keeps the UI consistent as new widget types are added.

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

Desktop

```text
-------------------------------------------

 Controls

 Theme
 Colors
 Typography
 CSS

 | Live Preview |

-------------------------------------------
```

Mobile

```text
Preview

Theme

Colors

Typography

CSS
```

Preview remains visible whenever possible.

---

# Future Widget Types

This section describes end-state extensibility requirements rather than immediate Phase 1 scope.

The UI must support additional widget types without requiring structural rewrites.

New widget types should integrate into:

* Content Hub
* Widget Grid
* Widget Creation Wizard

Without requiring navigation changes.

---

# Design Principle

Users publish content.

Users rarely configure widgets.

Optimize the interface for content creation and content management.

Do not optimize for widget configuration.







