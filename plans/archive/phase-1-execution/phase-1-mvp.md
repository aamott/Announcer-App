# Phase 1 — MVP

## Goal

Validate the core architecture for a multi-widget platform by delivering a
production-ready announcement widget.

## Phase intent

Internal MVP proving architecture, permissions, widget runtime, analytics pipeline,
billing boundaries, and extensibility. Not the public launch (Phase 3).

## Included features

**Authentication:** email/password, Google SSO, email verification

**User management:** profiles, subscription management, spending limits

**Collaboration:** Owner, Editor, Announcement Manager, Viewer

| Tier | Collaborators |
|------|---------------|
| Free | 1 |
| Standard | 5 |
| Premium | Unlimited |

**Announcement widget:** feed, themes, custom CSS, live preview

**Widget management:** create, edit, delete, clone, share

**Analytics:** total views, monthly views, per-widget views (informational)

**Billing:** subscriptions, PAYG, spending caps, threshold billing

**Admin tools:** user, widget, subscription lookup

## Explicitly excluded

Do NOT implement in Phase 1:

- Blog, Changelog, Status, Newsletter widgets
- Scheduled publishing, drafts, revision history

These belong to future phases. See `STATUS.md` for Phase 2/3 planning.

## Related plans

- Build order: `phase-1-build-spine.md`, `phase-1-build-features.md`
- UI subset: `phase-1-ui-nav.md`, `phase-1-ui-pages.md`, `phase-1-ui-widgets.md`
- End-state UI: `ui-design-core.md`, `ui-design-widgets.md`
