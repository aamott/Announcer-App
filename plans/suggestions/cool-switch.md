# Cool Switch (Suggestion)

Reference implementation for Design/Code mode toggle in the Widget Designer.
Full code sample: `archive/suggestions/Cool_switch.md`.

## Pattern

Compact pill switch with sliding capsule and fading label (`Design` ↔ `Code`).
Uses `role="switch"`, `aria-checked`, respects `prefers-reduced-motion`.

## Notes for AnnounceIt

- Adapt to project CSS modules (no inline CSS; no Tailwind in dashboard)
- Reuse in `apps/dashboard/src/widgets/designer/` toolbar
- WP-16 implemented designer; switch pattern may refine existing toggle

Not phased — UX reference only.
