# AnnounceIt Product Overview

## Purpose

AnnounceIt allows website owners to update their websites from any device without modifying website code, editing source files, committing to Git, or redeploying their site.

The user embeds a widget once, then manages content through a dashboard. Updates appear on the website through the embedded widget without requiring a redeploy.

The primary goal is:

> Update your website from your phone without touching your website.

---

# Core Product

AnnounceIt is not a website builder.

AnnounceIt is not a full CMS.

AnnounceIt is a platform for embeddable content widgets that add dynamic content to static websites.

Users:

1. Create a widget.
2. Customize its appearance.
3. Embed it into their website.
4. Manage content through the dashboard.

---

# Primary Widget

## Announcement Widget

This is the flagship product and primary MVP.

Purpose:

Display announcements, updates, notices, and news on a static website.

Examples:

* Business updates
* Maintenance notices
* Community announcements
* Product updates
* Open source project news
* Event notifications

Features:

* Multiple announcements
* Themes
* Custom CSS
* Mobile-friendly
* Live preview
* Analytics
* Collaboration

The announcement widget is the primary Phase 1 product focus.

---

# Future Widgets

## Blog Widget

Purpose:

Provide a lightweight blog system for static websites.

Features:

* Posts
* Pagination
* Categories
* Search
* Themes

Allows users to add a blog to a static website without building a CMS.

---

## Changelog Widget

Purpose:

Display product updates and release notes.

Ideal for:

* SaaS products
* Applications
* Open source projects

---

## Status Widget

Purpose:

Display operational status information.

Examples:

* Service availability
* Maintenance notices
* Outage reports

---

## Newsletter Widget

Purpose:

Collect email subscribers directly from a static website.

---

# Long-Term Vision

AnnounceIt becomes the easiest way to add dynamic content to a static website.

Instead of editing code, users manage content from a dashboard.

Instead of deploying websites, users publish updates without redeploying the website.

The platform evolves from announcement widgets into a collection of embeddable content systems that can be dropped into any website with a single embed code.

---

# Phase Strategy

Phase 1 exists to validate the architecture, extensibility, and shared systems needed for the full multi-widget platform.

It is not intended to optimize for the fastest monetization path or serve as the public launch.

The product is not planned for public deployment until Phase 3, when all planned widget types are implemented.

Each phase should extend the same core systems with minimal rewrites.

UI, APIs, data models, and routing should evolve incrementally rather than be redesigned between phases.

---

# Success Criteria

A user should be able to:

1. Create an account.
2. Create a widget.
3. Paste one embed code into their website.
4. Publish an announcement from their phone.
5. See it appear on their website without updating website code again.

Without touching website code again.


# Technology Stack

Frontend:

* React
* TypeScript
* Vite

Hosting:

* Cloudflare Pages
* Cloudflare Workers

Authentication:

* Supabase Auth

Database:

* Supabase PostgreSQL

Billing:

* Stripe

Email:

* Resend

Error Monitoring:

* Sentry

Bot Protection:

* Cloudflare Turnstile

Caching:

* Browser LocalStorage
* Cloudflare Edge Cache

Scheduling:

* Cloudflare Cron Triggers (Phase 2)

Realtime:

* Supabase Realtime (Phase 3)


