# 08_INFRASTRUCTURE.md

# MVP Infrastructure

## Cloudflare Pages

Hosts:

* Dashboard
* Admin Panel

---

## Cloudflare Workers

Hosts:

* Widget runtime
* Public APIs
* Edge logic

---

## Edge Caching

Cache:

* Widget configuration
* Announcement data

Use:

* stale-while-revalidate

---

## Browser Caching

Default:

30 seconds

Premium users may customize.

Implementation:

* LocalStorage

Future:

* Cache API support

---

# Phase 2

## Cron Triggers

Used for:

* Scheduled announcements
* Scheduled blog posts
* Billing maintenance jobs

---

# Phase 3

## Realtime Features

Technology:

* Supabase Realtime

Used for:

* Live dashboard updates
* Realtime collaboration
