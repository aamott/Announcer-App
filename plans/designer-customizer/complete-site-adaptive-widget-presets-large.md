# Story: Site-adaptive widget presets

- Epic `plan:designer-customizer`
- Specs `plans/features/embed-ux.md` and `plans/features/ui-design-widgets.md`

## Approach

Scope generated CSS to the embed mount with zero extra specificity. The existing loader and pasted snippets already support data-attribute and legacy ID mounts. Preserve the sanitized custom CSS and its cascade. A shadow root would change host selectors that style existing embeds. Native CSS scope would require dropping older browsers or duplicating the generated rules.

Use the shared renderer's catalog for Announcement strip, Sidebar card, and Match site. The strip selects the existing one-at-a-time Announcement layout. Match site uses inherited styles and an optional host accent variable. Use the simulated page's foreground and font in the dashboard iframe. Local previews continue to use the same renderer and can run with the real host CSS on localhost.

Extend CSS help with an inspect mode and a keyboard-selectable list of parts. While inspection is active, the sandbox opens disclosure content and reports a known part ID to the exact dashboard origin. The dashboard accepts reports only from its current opaque preview frame. Keep browsing and the normal preview available when inspection is off.

## Acceptance

- Two embeds with different design settings on a single page keep their own built-in styles, including legacy mounts. Existing host styles and authored overrides retain their cascade.
- All presets are available where applicable, use the existing draft/save flow, and share the live and preview renderer. Changing host text styles or the accent updates the adaptive embed without a new request.
- Inspection can identify a rendered part and open its CSS override. Phone keyboard geometry and standard preview browsing continue to work.
- Repository and browser checks pass. Record architectural follow-ups in the refactor backlog.

## Verification

Twelve Chromium cases covered per-instance styles, real host styles and accent changes, both mount forms, preview inspection, mobile keyboard layout, local CSS review, and live and scheduled feed behavior. The schedule test now owns a fresh disposable fixture so it can run when the shared seed dates expire. Scoping a one-item default widget's rendered JSON added 79 bytes under gzip. The new themes make no additional requests. The offline viewer is version 2.

The dashboard production build, full repository verification, and both runtime integration checks passed. The existing dashboard bundle-size warning remains in `plans/REFACTOR-BACKLOG.md`.
