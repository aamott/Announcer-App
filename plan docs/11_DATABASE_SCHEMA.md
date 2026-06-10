# 11_DATABASE_SCHEMA.md

# Database

Technology:

Supabase PostgreSQL

---

# Core Tables

users

widgets

widget_collaborators

announcements

subscriptions

usage_events

audit_logs

notifications

---

# Widgets

Each widget:

* Has one Owner
* Has many collaborators
* Has many announcements

---

# Collaborators

Roles:

* Owner
* Editor
* Announcement Manager
* Viewer

---

# Usage Events

Store:

* Widget ID
* Timestamp
* View count
* Billing status

Purpose:

* Analytics
* Billing reporting
* Auditing

Stripe remains billing source of truth.

---

# Audit Logs

Immutable.

Track:

* Role changes
* Ownership transfers
* Billing actions
* Widget changes

---

# Phase 2

scheduled_publications

blog_posts

---

# Phase 3

realtime_presence

collaborative_sessions
