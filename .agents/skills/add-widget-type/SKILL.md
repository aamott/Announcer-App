---
name: add-widget-type
description: Add an embeddable widget type to AnnounceIt using its existing creation, editor, renderer, permissions, and serving paths.
---

# Add a widget type

Read the widget specifications in `plans/features/ui-design-widgets.md`, `plans/features/embed-ux.md`, and `plans/features/database.md` before choosing the storage and rendering model.

- Use widget configuration for a bounded single block like Callout. Inline content writes from a content editor must update only that content field. Use the existing configuration revision to invalidate cached markup.
- Reuse the shared feed rows for independent entries with the current title, body, publish state, and schedule. Blog and FAQ share the `announcements` table and its existing authorization, feed limits, and cache revision. Give a type its own storage when it needs distinct fields, queries, or a different lifecycle.
- Add the type to the database enum and shared catalogue in `packages/types/src/widget-types.ts`. Check the creation handoff, both Widgets list layouts, widget settings, guided setup, and what Overview considers published. Entry types participate in the Content hub and its destination picker.
- Keep rendering in `packages/widget-renderer/src/index.ts`. Use the canonical renderer for the embed, designer, and any unsaved preview. Validate and bound content at the write boundary, escape text, and validate link protocols before emitting links. Keep type-specific CSS and scripts out of other types' payloads.
- Reuse the runtime's approved-domain checks, allowance, metering, and lifecycle. The content snapshot uses a widget revision and a schedule boundary. Inline types can skip feed and schedule queries. Scheduled feeds must continue to expire at the first publication transition.

Verify in development with a real embed and authenticated owner, content editor, and viewer roles. Exercise create-to-publish, saved and unsaved preview, copied embeds on an unapproved site, cache refresh after publication, and shared account quota. Use local unit tests for the changed decision paths so the development PR can pass coverage as well as browser and integration tests. Apply the schema in the target environment before deploying code that creates the new type.
