# UI Design — Widgets (End State)

Core philosophy and shell: `ui-design-core.md` (same folder).

## Widgets Home

Responsive cards default; desktop may add dense list toggle later. Never table-only.

**Card click:** body → Widget Details; `Publish` → type-specific editor; `Design` → Widget Designer. Kebab: secondary/destructive actions.

**Visible:** Publish, Design. **Kebab:** details, copy embed, rename, clone, share, settings, delete (with confirm).

**Card shows:** type badge, name, lifecycle badge when non-active, embed status, published count, views, updated, permission-aware actions. Names wrap 2+ lines before truncate. Embed status is factual (`firstServedAt` null = no verified browser-embed serve; timestamp = first active payload served to a browser-originated embed request), not a static “ready” label or proof of installation/rendering on a desired host page.

## Widget detail

Header: name, type, lifecycle status badge when non-active, actions `[ Publish ] [ Design ] [ Copy embed ] [ ... ]`.

**Sections:** Overview, Content, Design, Analytics, Sharing, Settings — same for every widget type.

Overview loads compact summary only; lazy-load full content, charts, collaborators, design code for deeper tabs.

## Lifecycle and deletion

Owner-only controls publish/restore to active, unpublish to draft, archive, restore, and delete. Archived widgets are owner-restorable; delete is a confirmed soft-delete tombstone hidden from customer lists. Delete copy must state exactly what happens: embeds stop rendering, content/usage/billing history is preserved, and restoration requires support. Non-owners never see lifecycle or delete controls.

## Creation wizard

Step 1: type (Announcement, Blog, Changelog, Status, Newsletter) Step 2: name → Step 3: appearance → Step 4: embed code.

Phase 1 selects Announcement only; preserve steps for future types.

## Widget Designer

Full-screen modal. Design/Code switch, device preview (desktop/tablet/mobile), local draft, explicit Save/Discard. Generic across widget types — customizes container/presentation, not content items.

Tabs: Basics (name, behavioral config incl. `maxItems` cap — empty = unbounded), Theme, Custom CSS. The preview consumes the shared widget renderer and the widget’s real published announcements, applying the in-progress `maxItems` cap; renderer loading/error/empty states are explicit rather than sample content.

## Publish label by type

Card uses generic `Publish`; editor title is type-specific (announcement, post, changelog entry, status update).

## Long names

Expected (projects, clients, environments). All surfaces: safe wrap/truncate, accessible full name, actions remain reachable.
