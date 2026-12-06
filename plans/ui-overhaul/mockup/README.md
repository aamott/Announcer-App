# Mockup conventions

Static HTML mockups for design feedback. No frameworks — plain HTML + the repo's
real compiled Tailwind CSS.

## Rules for mockup authors

1. Every page is a standalone `.html` file in this directory linking `assets/app.css`.
2. **After creating/editing any HTML file, rebuild the CSS** so new utilities are generated:
   `node node_modules/@tailwindcss/cli/dist/index.mjs -i plans/ui-overhaul/mockup/input.css -o plans/ui-overhaul/mockup/assets/app.css`
   (run from repo root; npx may be sandbox-denied).
3. Use ONLY semantic token utilities (bg-canvas, bg-surface, text-foreground, text-muted,
   border-border, text-primary, bg-primary, text-danger, etc.) — the default Tailwind
   palette is disabled and won't compile. Check `packages/ui/src/styles/tailwind-theme.css`
   for available utilities and `tokens.css` for font-size tokens (text-micro/sm/base/lg/xl exist).
4. Use realistic data: real-sounding widget names ("Holiday Sale Banner", "Product Updates"),
   realistic view counts, timestamps, email addresses. No lorem ipsum.
5. Every page gets a floating mockup toolbar (fixed bottom-right, small, `mockup-bar` id):
   links to variant sibling pages + a viewport label helper is NOT needed (browser resize).
   Keep it unobtrusive: small text, semi-transparent.
6. Viewport behavior must be REAL responsive HTML (the user resizes the browser).
   Implement mobile layouts with the same breakpoint model as the design docs:
   phone `<768` (sm:hidden/md:), tablet `768-1023`, desktop `1024-1439`, wide `1440+`.
   Tailwind defaults differ — use md: for 768 and lg: for 1024 which is close enough
   for mockup purposes.
7. Dark mode follows system (media query) — no toggle needed.
8. Annotations: where a design decision needs feedback, add a small dashed-border note
   box directly in the layout, visually distinct (use `border-dashed border-primary`
   and text-micro).
9. Interactive elements (tabs, menus) need NO javascript — static representation of
   one state is fine; use separate HTML files for important alternate states.
10. Index page `index.html` links everything, grouped by surface, with one-line
    descriptions of what feedback is needed per variant.
11. Interactivity exception: small vanilla `<script>` is allowed for tab switching or
    menu open/close IF it makes feedback much easier — keep it under 20 lines.
