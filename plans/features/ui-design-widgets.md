# UI Design — Widgets (End State)

Core philosophy and shell: `ui-design-core.md` (same folder).

## Widgets Home

Responsive cards default; desktop may add dense list toggle later. Never table-only.

**Card click:** body → Widget Details; `Publish` → type-specific editor;
`Design` → Widget Designer. Kebab: secondary/destructive actions.

**Visible:** Publish, Design. **Kebab:** details, copy embed, rename, clone,
share, settings, delete (with confirm).

**Card shows:** type badge, name, embed status, published count, views, updated,
permission-aware actions. Names wrap 2+ lines before truncate.

## Widget detail

Header: name, type, status (when data model supports it), actions
`[ Publish ] [ Design ] [ Copy embed ] [ ... ]`.

**Sections:** Overview, Content, Design, Analytics, Sharing, Settings — same for
every widget type.

Overview loads compact summary only; lazy-load full content, charts, collaborators,
design code for deeper tabs.

## Creation wizard

Step 1: type (Announcement, Blog, Changelog, Status, Newsletter)
Step 2: name → Step 3: appearance → Step 4: embed code.

Phase 1 selects Announcement only; preserve steps for future types.

## Widget Designer

Full-screen modal. Design/Code switch, device preview (desktop/tablet/mobile),
local draft, explicit Save/Discard. Generic across widget types — customizes
container/presentation, not content items. See `suggestions/widget-designer.md`.

Tabs: Basics (name, behavioral config incl. `maxItems` cap — empty = unbounded),
Theme, Custom CSS.

## Publish label by type

Card uses generic `Publish`; editor title is type-specific (announcement, post,
changelog entry, status update).

## Long names

Expected (projects, clients, environments). All surfaces: safe wrap/truncate,
accessible full name, actions remain reachable.
