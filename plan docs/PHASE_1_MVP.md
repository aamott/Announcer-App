# PHASE_1_MVP.md

# Goal

Validate the core architecture for a multi-widget platform by delivering a production-ready announcement widget implementation.

---

# Phase Intent

Phase 1 is an internal MVP focused on proving the architecture, permissions model, widget runtime, analytics pipeline, billing boundaries, and extensibility of the platform.

It is not intended to optimize for early monetization or act as the public launch.

Public deployment is planned for Phase 3 after the full widget system is in place.

Decisions made in Phase 1 should minimize rewrites in later phases.

---

# Included Features

## Authentication

* Email/password
* Google SSO
* Email verification

---

## User Management

* Profiles
* Subscription management
* Spending limits

---

## Collaboration

Roles:

* Owner
* Editor
* Announcement Manager
* Viewer

Limits:

| Tier     | Collaborators |
| -------- | ------------- |
| Free     | 1             |
| Standard | 5             |
| Premium  | Unlimited     |

---

## Announcement Widget

Features:

* Announcement feed
* Themes
* Custom CSS
* Live preview

---

## Widget Management

* Create widget
* Edit widget
* Delete widget
* Clone widget
* Share widget

---

## Analytics

* Total views
* Monthly views
* Widget views

---

## Billing

* Subscriptions
* PAYG
* Spending caps
* Threshold billing

---

## Admin Tools

* User lookup
* Widget lookup
* Subscription lookup

---

# Explicitly Excluded

Do NOT implement:

* Blog widgets
* Scheduled publishing
* Drafts
* Revision history
* Status widgets
* Changelog widgets
* Newsletter widgets

These belong to future phases.

