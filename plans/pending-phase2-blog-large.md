# Epic: Phase 2 — Blog

**Status: planning not yet authored.** Do not start implementation stories until
the items below are done.

## Planning tasks

- [ ] Author feature spec `plans/features/widgets-blog.md` (living spec) <!-- docs-links-ignore -->
- [ ] Author stories in `plans/phase2-blog/` (data model, runtime, dashboard UI) <!-- docs-links-ignore -->
- [ ] Update `architecture.md` for blog content model

## Gate

Blocked by `plans/pending-phase1-hardening-medium.md` — hardening stories must be
complete or waived first.

## Reserved schema

`plans/features/database.md` reserves `scheduled_publications`, `blog_posts`.

## Questions the blog spec must answer (from 2026-12 review)

1. SEO: are posts crawlable/permalinks/server-rendered, or embed-only feed?
2. Post lifecycle: draft/scheduled/published/unpublished/archived + failure behavior
3. Authoring model: plain text vs Markdown vs rich text; links, images, media
4. Presentation: list vs detail, pagination, timestamps, authors, tags, excerpts
5. Embed behavior: no posts, long posts, slow networks, restricted state
6. Do not carry forward announcement gaps: unspecified ordering, no unsaved-change
   guard, designer/runtime mismatch, no embed verification
