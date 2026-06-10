# System Architecture

Applications:

dashboard.announceit.com

widgets.announceit.com

admin.announceit.com

---

# Frontend

Technology:

* React
* TypeScript
* Vite

Hosted on:

* Cloudflare Pages

---

# Widget Runtime

Technology:

* Cloudflare Workers

Responsibilities:

* Serve widget content
* Edge caching
* Usage tracking
* Permission validation

---

# Database

Technology:

* Supabase PostgreSQL

Stores:

* Users
* Widgets
* Announcements
* Collaborators
* Audit Logs
* Analytics

---

# Authentication

Technology:

* Supabase Auth

Supports:

* Email/password
* Google SSO

---

# Email

Technology:

* Resend

Used for:

* Verification emails
* Password resets
* Billing alerts
* Collaborator invitations

---

# Monitoring

Technology:

* Sentry

Tracks:

* Dashboard errors
* Widget runtime errors
* API failures

---

# Security

Technology:

* Cloudflare Turnstile

Protects:

* Signup
* Login
* Widget endpoints
* Public forms
