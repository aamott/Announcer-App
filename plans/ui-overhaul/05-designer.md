# Widget Designer — Layout Exploration (Surface #6, P2)

The layout exploration below records earlier decisions. The current button-based Design workflow is specified in [UI Design — Widgets](../features/ui-design-widgets.md#widget-designer).

> ## Decided direction (owner-approved)
>
> - The designer is a **dedicated full-screen ROUTE** — `/widgets/:id/design` — **not a modal**. This is Approach A below; the spec'd full-screen modal (and Approach B) is rejected.
> - The **page-context canvas** — your site behind the widget — is the **default preview** (concept A's canvas / `designer-dark-context` direction).
> - Entry is via the widget page's **Customize** toolbar button (see `04-widget-detail.md`); there is no longer a Design tab, so the "dead-end tab" problem this doc describes is gone entirely.
> - **Name and restrictedMessage live in Settings**; copy-embed/install guidance also remains outside the designer.
> - **Item count is Designer-owned** through “include up to” and “visible at once,” because count is inseparable from layout. Legacy `maxItems` migrates into “include up to”; backend validation and payload-size/abuse caps remain. Settings keeps only a read-only count summary/deep link. This supersedes the older design-only/maxItems-to-Settings decision in this document.
> - Final organization is **placement-first**: `where → shape → browsing → style`. Layouts are type-aware. Browsing is manual-first: arrows + dots for one-at-a-time, horizontal swipe/scroll for card rows, expand/collapse for Blog/FAQ. Auto-rotate is advanced-only, off by default, never the only navigation, and must pause on hover/focus and respect reduced motion. Ticker/marquee remains excluded.
> - Mobile uses the approved fixed-layout keyboard contract below: compact current-mode pill, explicit Save, Discard/secondary actions in `⋮`, no outer scrolling page around scrolling inner regions, and keyboard-open Code mode composed as skinny header → live preview → exact 5px neutral divider → Monaco → keyboard.
>
> Superseded below: Approach B (refined modal) as a fallback position, Approach C (inline tab designer), and every older statement that conflicts with the updated count ownership, placement-first organization, compact mobile mode switch, or keyboard-open composition. Still binding where consistent: the token inventory, progressive disclosure model, preview-context work, routed-designer decision, and acceptance notes in §8.

---

ASCII wireframe exploration only. No HTML/CSS/JS. Three approaches at four viewports (360 / 768 / 1280 / 1920), plus shared decisions on preview contexts, theme gallery, token editing UX, the custom-CSS power path, dirty/publish flow, and error states. Ends with a comparison table and recommendation.

---

## 0. Ground truth (what exists today)

### Current architecture (apps/dashboard/src/widgets/designer/)

- **Entry:** `DesignTab.tsx` shows one line of text ("Active theme: X") + a **Customize** button that opens `WidgetDesignerDialog` — a full-screen modal.
- **Dialog layout:** stacked vertical — header (title + ×) → `DesignerNav` toolbar → error/notice strips → **preview on top (55%)** → **editor on bottom (45%)**.
- **Toolbar (`DesignerNav`):** two decorative filler icons (?!), viewport switcher (Desktop/Tablet/Mobile), Design/Code mode toggle, Save + Discard as square icon-only buttons. At ≤640px everything collapses into two dropdowns + a kebab menu.
- **Editor (`DesignerEditor`):** tab strip — Basics / Theme / Colors / Typography / Layout. Theme tab is a grid of **text-only cards** (label + description, no visual preview of the theme). Token tabs are rows of label + free-text input, with a native `<input type=color>` swatch appearing only when the current value is exactly `#rrggbb`.
- **Code mode (`CodeEditor`):** Monaco, `vs-dark` always, two-way synced with token controls through a managed `:root` sentinel block (`codeSync.ts`). Editing CSS re-parses into tokens; editing tokens regenerates the managed block. Round-trip stable. This is genuinely good engineering — keep the mechanism, reskin the framing.
- **Preview (`WidgetPreview`):** sandboxed iframe (`sandbox=""`, srcdoc) rendering the real runtime markup via `@announceit/widget-renderer` — same contract as the served embed. Frame max-width animates between three viewport sizes. Surrounding canvas is a checkerboard. Content = the widget's real published announcements, capped by the in-progress `maxItems`.
- **State (`useDesignerState`):** single draft, dirty-tracking vs last-saved, discard/ close confirmation, explicit Save. Save persists rename + config as separate calls.

### The actual design vocabulary (packages/widget-renderer)

Small. This matters — the token surface is **not** overwhelming:

| Group | Token | Kind | Notes |
| --- | --- | --- | --- |
| colors | backgroundColor, textColor, accentColor, borderColor | color | 4 colors total |
| typography | fontFamily | text | free text today; should be curated select |
| typography | fontSize, titleSize | size | px values |
| layout | cornerRadius, itemSpacing, padding | size | px values |

**10 tokens, 4 themes** (Default / Minimal / Midnight / Card), plus free-form `customCss` as the unlimited power path. Non-visual config living in the same dialog: widget name, maxItems, restrictedMessage, copy-embed button ("Basics" tab).

### What the majority user actually does

Picks a theme. Tweaks accent color, maybe background, maybe radius. Never opens Code mode. The design must make that path take under 60 seconds and feel delightful, while keeping token-level and CSS-level power one disclosure step away. The current UI makes even the simple path feel like a control panel: text-only theme cards, hex strings in bare text inputs, icon-only save buttons, decorative filler icons eating toolbar space.

### Problems with the current UI (to fix in every approach)

1. Theme cards are text-only — users must select a theme blind, then look at the preview. The gallery should _show_ each theme.
2. Size tokens are bare text inputs — users type "12px" freehand with no validation, no slider, no unit hint, no reset-to-theme-default.
3. Color tokens: native color picker only appears for exact `#rrggbb` values; `transparent` (Minimal's border) or `rgb()` values silently lose the swatch. No way to reset a token to the theme default; overrides are indistinguishable from inherited values.
4. No "which tokens have I overridden?" affordance anywhere — dirty state is binary, not per-field.
5. The preview sits on a bare checkerboard. Embeds live on customer websites — users cannot answer the one question they actually have: "will this look right on _my_ site?"
6. Toolbar: filler icons, icon-only Save/Discard with no labels, and save/discard buried in a kebab on mobile — the two most important actions are the least visible.
7. The Design tab itself is a dead end — one sentence and a button. All the complexity cost of a modal with none of the wayfinding payoff.
8. Monaco `vs-dark` hardcoded regardless of dashboard theme.
9. No CSS error surfacing: invalid CSS fails silently in the preview (browser drops bad declarations). Monaco has CSS lint built in but nothing surfaces runtime impact.

---

## 1. The mobile position (decision up front)

**Position: designing is a desktop-primary task, but simple customization MUST work on a phone. The power path (custom CSS) is desktop-optimized, never blocked.**

Reasoning:

- The product pitch — "update your website from your phone" — is about _content_, not design. But a user who just embedded their widget from a laptop will absolutely pull out their phone at dinner, hate the blue accent, and want to fix it. Blocking or half-breaking that flow contradicts the brand.
- Token editing (color pickers, sliders) works fine on touch. Monaco on a 360px touchscreen genuinely doesn't — but degrading it to "read-only with a desktop notice" would violate fail-loudly and lock out the rare power user. So: Code mode remains available on mobile, simply framed as a cramped-but-functional fallback.
- The preview is the mobile problem: a phone-width designer previewing a desktop-width embed needs horizontal framing, not lies. Solution shared across approaches: on small screens the preview frame renders at the selected viewport width inside a horizontally scrollable stage, with the width labeled — honest rather than squished.

**Simple/Advanced split decision: yes, but as progressive disclosure, not a mode toggle.** The final panel leads with placement-first decisions (`where → shape → browsing → style`) rather than opening with Theme. Style remains lightweight — theme/style recipes, colors, and radius are the “90% job” — while typography/spacing details and the CSS editor sit behind explicit disclosure. A hard simple/advanced mode switch was considered and rejected: disclosure keeps one mental model where advanced controls are simply “more of the same panel”. (Exception: Code mode IS a distinct mode — it's a different editing paradigm, not just more controls.)

---

## 2. Shared design decisions (apply to all three approaches)

### 2.1 Preview stage — contexts, not just viewports

The one question users have: "will it look right on MY site?" A checkerboard answers nothing. The preview stage gets two independent axes:

**Axis 1 — device width** (existing, keep): Desktop (~960px) / Tablet (~640px) / Mobile (~375px) frame widths, animated.

**Axis 2 — page context** (new): the surface behind the widget inside the preview. Since embeds live on arbitrary customer pages, offer:

```
Context: (•) Light page   ( ) Dark page   ( ) Checkerboard   ( ) Custom…
```

- Light page: flat `#ffffff` surround with faint body-copy placeholder lines? No — keep it honest: plain surround, no fake content. The point is contrast judgment, not LARPing someone's site. (A "sample article page" mock was considered and rejected: it implies fidelity we can't deliver and doubles preview maintenance.)
- Dark page: `#14171c`-ish surround — critical because **the widget's theme is independent of the dashboard's dark mode**, and Midnight-on-white-checkerboard is exactly the misjudgment users make today.
- Checkerboard: current behavior, for judging transparency (Minimal has `borderColor: transparent`, padding 0 — transparency is a real feature).
- Custom: hex input for users who know their site's background. Cheap, high value. Persist in localStorage per user, not in widget config — it's a preview preference, not design data.

```
┌─ Preview stage chrome ────────────────────────────────────────────┐
│ [🖥][💻][📱]  width        bg: (Light|Dark|Checker|Custom)  ⟳ reload│
│ ┌───────────────────────────────────────────────────────────┐    │
│ │░ SURROUND (context color) ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│    │
│ │░  ┌──────────────────────────────────────────────┐       ░│    │
│ │░  │  IFRAME: real runtime markup, width = device │       ░│    │
│ │░  └──────────────────────────────────────────────┘       ░│    │
│ │░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│    │
│ └───────────────────────────────────────────────────────────┘    │
│ 960px · theme: midnight · 3 announcements                         │
└───────────────────────────────────────────────────────────────────┘
```

The status line under the stage (frame width, active theme, include-up-to/visible-at-once summary) is cheap orientation that prevents "wait, which theme am I looking at?" moments. The widget iframe keeps a sandboxed srcdoc security boundary. Static progressive-enhancement scripts are allowed only for layouts that need arrows/dots, scroll buttons, or single-open behavior; purely static and restricted documents remain scriptless. Nothing in the redesign weakens the no-same-origin, no-form, no-popup iframe boundary. Loading/error states stay outside the iframe (already correct).

### 2.2 Theme gallery — show, don't tell

Replace text-only cards with **live mini-previews**: each card renders a tiny static mock (one article: title bar, two text lines) using that theme's actual tokens — pure CSS miniatures, no iframe needed (four themes, trivial markup). Approximate ASCII:

```
┌─ Theme ─────────────────────────────────────────────────────┐
│ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌───────────┐│
│ │┌───────────┐│ │┌───────────┐│ │┌───────────┐│ │┌─────────┐││
│ ││ ▓▓▓▓▓      ││ │ ▓▓▓▓▓      ││ │░▓▓▓▓▓░     ││ │ ▓▓▓▓▓   │││
│ ││ ───────    ││ │ ───────    ││ │░──────░     ││ │ ─────── │││
│ │└───────────┘│ ││           ││ │└───────────┘│ │└─────────┘││
│ │ Default     │ │ Minimal     │ │ Midnight    │ │ Card      ││
│ └─────────────┘ └─────────────┘ └─────────────┘ └───────────┘│
│   ● selected ring + checkmark badge; radio group semantics    │
└───────────────────────────────────────────────────────────────┘
```

Behavior notes:

- Selecting a theme does NOT clear token overrides (current behavior — overrides cascade). The redesign must _surface_ this: after switching themes with overrides present, show an inline note: "3 customizations carried over · Reset all" — the current silent-cascade is a real footgun (user picks Midnight, their white backgroundColor override follows them into darkness).
- Keyboard: it's a radiogroup, arrow keys move between themes, matching current (correct) semantics.
- Future themes (a catalog is an obvious growth path) slot into the same grid; if the catalog grows past ~8, group/filter later — don't build it now.

### 2.3 Token editing UX

Three control types, one per kind:

**Color tokens** — swatch + hex input + reset, always:

```
Background   ┌────┐ ┌──────────────┐
             │ ██ │ │ #ffffff    ✕ │← ✕ = reset to theme default,
             └────┘ └──────────────┘    visible ONLY when overridden
```

- Swatch is a button opening a proper color picker popover (native `input[type=color]` is fine for v1 inside the popover — but the swatch must ALWAYS render, even when the value is `transparent`/non-hex; in that case show the checkerboard-in-swatch pattern and let the picker replace the value with a hex).
- Hex input validates loose-hex (`#fff`, `fff`, `#ffffff`) and normalizes; invalid text shows inline error styling but is NOT reverted while typing (same no-cursor-jump principle as the CSS editor). Invalid values simply don't reach the preview.
- Overridden tokens get a small dot/tint on the label — scanability for "what have I customized?"

**Size tokens** — slider + number input combo:

```
Corner radius   [─────●──────────]  [ 8] px   ✕
                 0        24
```

- Slider ranges per token (radius 0–24, spacing 0–48, padding 0–48, font sizes 12–24). Slider covers the sane range; the number input accepts anything (power users can type `2rem` — renderer takes any CSS length). Sliders are keyboard-accessible natively.
- Typography group stays a disclosure ("Fine-tune typography") because font-size sliders are the worst density-to-value ratio in the panel — most users never touch them.

**fontFamily** — curated select, not free text:

```
Font family  [ System default                                  ▾]
             System default / Serif / Mono / Rounded / Match my site…
```

"Match my site" = `inherit`-oriented stack — actually meaningful for embeds! Free text remains reachable via Code mode. This replaces today's worst control (a blank text field expecting a valid CSS font stack from a non-developer).

### 2.4 The custom CSS power path

Placement: a distinct **Code** mode (kept), entered via a clearly-labeled segmented control — not a cryptic icon pair. First entry per session shows a one-line warning strip (dismissible, not a modal gate):

```
┌──────────────────────────────────────────────────────────────────┐
│ ⚠ Custom CSS is powerful: it applies to your live embed after    │
│   save. It is sanitized server-side, but broken CSS can hide     │
│   your widget.                              [Learn more]  ✕      │
└──────────────────────────────────────────────────────────────────┘
```

Key facts to communicate: (a) it affects the LIVE embed once saved — this is a production surface; (b) sanitized server-side (the worker does this — honest copy); (c) the managed token block at the top is generated — editing the Design controls rewrites it. The sentinel comments already explain this inline in the editor; the warning strip points at it.

**Error states for invalid CSS** (today: silence):

1. Monaco's built-in CSS lint gives in-editor squiggles — free, keep.
2. New: a non-blocking status line below the editor — "2 declarations invalid — they will be ignored by browsers" — derived from a lightweight client-side parse. Non-blocking because CSS validity is a spectrum and browsers are forgiving; hard- blocking save would violate fail-open philosophy for marginal cases. But invalid CSS that parses into a broken PREVIEW must never break the designer itself — the iframe sandbox already guarantees this; note in acceptance criteria.
3. A "preview looks empty / broken?" escape hatch: one-click "Disable custom CSS in preview" toggle that renders the preview without the custom layer — lets users bisect whether their CSS or their content is the problem. Cheap, high-debugging-value.

Monaco theme must follow the dashboard theme (`vs-dark` in dark mode, `vs` in light) instead of hardcoded `vs-dark`. The full workbench also needs selector reference/insertion, a compiled-CSS view, `--aw-*` autocomplete, invalid-CSS status, and warnings for host-affecting selectors or properties. Whether dangerous host-affecting CSS is warn-only or partly hard-blocked remains an explicit open policy decision; do not silently choose it during implementation.

### 2.5 Dirty state, save/discard/publish flow

Current explicit Save/Discard is correct — embeds are live production surfaces, so autosave is wrong. Keep it, but professionalize the affordances:

- Save/Discard become **labeled buttons** (icon + text), never icon-only. Save is primary-toned and disabled when clean or invalid; Discard is quiet/danger-secondary and disabled when clean. Desktop/wide widths keep both visible; the approved mobile exception keeps Save visible and places Discard in the labeled `⋮` overflow.
- Persistent dirty indication: "Unsaved changes" pill in the header/toolbar area, visible at all widths. The confirmation-on-close dialog stays (it's correct).
- Post-save: "Saved ✓" transient notice (existing) + the dirty pill clears. Save is non-navigating — user stays in the designer.
- `beforeunload` guard while dirty (currently missing — Escape/close are guarded but browser close isn't).
- Naming: **Save** not "Publish". The config saves are effectively instant-publish to the live embed; a single-word honest label plus one line of microcopy near save ("Applies to your live embed immediately") beats inventing a draft/staging system the backend doesn't have. (A real draft/publish-split is a future feature spec item, not a visual redesign item — noted, not designed here.)
- Rename and restrictedMessage move OUT of the designer (see §3.3), while layout-facing item count moves INTO it. The designer save remains one config-oriented persistence call rather than the current rename-then-config partial-failure matrix.

### 2.6 Keyboard accessibility requirements (all approaches)

- Theme gallery: radiogroup with arrow-key navigation.
- Viewport/context switchers: radiogroup or segmented control, arrow keys.
- Sliders: native keyboard support; number inputs normal.
- Monaco: `Ctrl/Cmd+S` inside the editor must trigger Save (it's the muscle-memory key; currently nothing). Global `Ctrl/Cmd+S` in the designer too.
- Escape close-confirm flow: focus moves INTO the alertdialog, returns on dismiss.
- Focus trap: required only in the dialog approach (B); the routed approach (A) is a normal page and needs none — a meaningful accessibility simplification, noted in the comparison.

---

## 3. APPROACH A — Dedicated full-screen designer route

The designer becomes a real page: `/widgets/:widgetId/design` IS the designer (the tab doesn't open a modal — the tab IS the surface). Left control panel, right preview stage, on desktop. This is the Figma/Webflow/Shopify-customizer mental model.

### 3.1 A at 1280px

```
┌────────────────────────────────────────────────────────────────────────────────┐
│ ← Back to widget   Customize: Spring Sale Banner       ● Unsaved  [Discard][Save]│
├────────────────────┬───────────────────────────────────────────────────────────┤
│ CONTROLS (360px)   │ PREVIEW STAGE                                             │
│                    │ [🖥 Desktop][💻][📱]   bg: [Light▾]                        │
│ ┌─ Theme ────────┐ │ ┌───────────────────────────────────────────────────────┐ │
│ │ [thumb][thumb] │ │ │░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│ │
│ │ [thumb][thumb] │ │ │░░┌──────────────────────────────────────────────┐░░░░│ │
│ └────────────────┘ │ │░│                                              │░░░│ │
│                    │ │░│   WIDGET IFRAME — live markup, device width   │░░░│ │
│ ┌─ Colors ───────┐ │ │░│                                              │░░░│ │
│ │ Accent   ██ #…✕│ │ │░└──────────────────────────────────────────────┘░░░│ │
│ │ Backgrnd ██ #… │ │ │░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│ │
│ │ Text     ██ #… │ │ └───────────────────────────────────────────────────────┘ │
│ │ Border   ██ #… │ │  960px · midnight · 3 announcements                        │
│ └────────────────┘ │                                                           │
│ ┌─ Shape ────────┐ │                                                           │
│ │ Radius [─●─] 8 │ │                                                           │
│ └────────────────┘ │                                                           │
│ ▸ Fine-tune typography (3)                                                     │
│ ▸ Layout & spacing (2)                                                         │
│                    │                                                           │
│ [ </> Custom CSS ] │                                                           │
│                    │                                                           │
├────────────────────┴───────────────────────────────────────────────────────────┤
└────────────────────────────────────────────────────────────────────────────────┘
```

Key traits:

- **Side-by-side**: controls left (fixed ~360px column, own scroll), preview right (fluid, own scroll). Both visible simultaneously — the core upgrade over the current stacked modal, where at real laptop heights the preview and editor fight for vertical space and the user edits blind-scrolled.
- Header: back link, widget name, dirty pill, labeled Discard/Save. Viewport + context controls sit in the stage toolbar, close to the thing they control.
- Disclosure sections (▸) keep the default panel short. The historical ASCII below shows Theme-first exploration; the binding organization is Where/Shape/Browsing/Style, with the lightweight style path visible without scrolling.
- "Custom CSS" button switches the left panel into Code mode (or swaps panel content — see 1280 code variant below).

### 3.2 A at 1280px — Code mode active

```
┌────────────────────────────────────────────────────────────────────────────────┐
│ ← Back   Customize: Spring Sale Banner    [Design|•Code•]   ● Unsaved  [Discard][Save]│
├──────────────────────────┬─────────────────────────────────────────────────────┤
│ ⚠ Custom CSS applies to your live embed after save.          ✕                 │
│ ┌──────────────────────┐ │ ┌─────────────────────────────────────────────────┐ │
│ │ MONACO               │ │ │░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│ │
│ │ /* announceit:design │ │ │░░┌────────────────────────────────────────┐░░░░│ │
│ │  -tokens — generated │ │ │░│             WIDGET IFRAME              │░░░│ │
│ │ :root {              │ │ │░└────────────────────────────────────────┘░░░│ │
│ │   --aw-accent:#5c7c… │ │ │░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░│ │
│ ───────────────────────┼─────────────────────────────────────────────────────┤
│ ⬡ 1 invalid declaration — will be ignored      [ ] Preview without custom CSS│
└──────────────────────────┴─────────────────────────────────────────────────────┘
```

Code mode replaces the control panel column with Monaco; preview stays put. Desktop keeps Design/Code as a labeled segmented control in the header. Monaco width ~480px, wider than design panel — code wants room; resizable splitter is a stretch goal. Mobile instead uses the compact current-mode pill described in §3.5.

### 3.3 A at 1920px

Same layout; the panel does not widen past ~400px (long measure forms are bad) and the stage absorbs the extra width. Optional at ≥1600px: a third, narrow right rail —

```
┌────────┬──────────────────────────────────────────────────┬──────────────┐
│ PANEL  │              PREVIEW STAGE                       │ CONTEXT RAIL │
│ 380px  │              fluid, centered                     │   240px      │
│        │                                                  │ Device: 960px│
│        │                                                  │ Theme: midn… │
│        │                                                  │ Overridden:  │
│        │                                                  │  • accentCol…│
│        │                                                  │  • cornerRad…│
│        │                                                  │ [Reset all]  │
└────────┴──────────────────────────────────────────────────┴──────────────┘
```

The context rail lists current overrides with per-token reset — power-user scannability using space that is otherwise dead. Purely additive; hidden below 1600px. (Nice-to-have, flagged as phase 2; not load-bearing for the recommendation.)

### 3.4 A at 768px — panel becomes a bottom sheet / stacked sections

_Historical exploration note: the ASCII compositions in §§3.4–3.5 predate the final fixed keyboard contract; where their page-flow geometry conflicts, the final contract in §3.5 wins._

At tablet widths a fixed 360px side panel starves the preview. Layout flips to **stacked with collapsible panel**: preview on top (fixed height ~40vh), controls in a bottom half, tab-style or accordion. Actually simpler: same side-by-side but narrower (280px panel) down to 768px? No — previewed desktop frame is 960px wide; at 768 screen the stage can't show it regardless (horizontal scroll handles that). Decision: at ≤1024px stack vertically:

```
┌──────────────────────────────────────────┐
│ ← Back   Customize — Spring…  ●  [Save]⋮ │
├──────────────────────────────────────────┤
│ [🖥][💻][•📱•]  bg:[Light▾]   (scrolls →) │
│ ┌──────────────────────────────────────┐ │
│ │░░┌──────────────────────────┐░░░░░░░░│→│  ← stage scrolls horizontally
│ │░░│  IFRAME at device width  │░░░░░░░░│→│    for frames wider than screen
│ │░░└──────────────────────────┘░░░░░░░░│→│
│ └──────────────────────────────────────┘ │
│ 375px · midnight · 3 items               │
├──────────────────────────────────────────┤
│ CONTROLS (accordion, first open)         │
│ ▾ Theme                                  │
│   [thumb][thumb][thumb][thumb] ← scroll  │
│ ▸ Colors (1 customized)                  │
│ ▸ Shape & spacing                        │
│ ▸ Typography                             │
│ [ </> Custom CSS ]                       │
└──────────────────────────────────────────┘
```

Save stays visible top-right; Discard moves into the ⋮ overflow at narrow widths — acceptable because Discard is destructive-rare while Save is primary-frequent. (This contradicts §2.5's "never buried"? No — §2.5 says never buried on desktop; at narrow widths the overflow is the standard mobile-first tradeoff, and Save — the important one — stays put.)

### 3.5 A at 360px — the honest mobile designer

```
┌──────────────────────────────┐
│ ←   Customize        ● [Save]│
├──────────────────────────────┤
│ [🖥][💻][📱]      bg [Light▾] │
│ ┌──────────────────────────┐ │
│ │░┌───────────────────┐░░░░│→│  iframe wider than screen:
│ │░│    WIDGET         │░░░░│→│  honest horizontal scroll,
│ │░└───────────────────┘░░░░│→│  width labeled below
│ └──────────────────────────┘ │
│ 960px · midnight · 3 items   │
├──────────────────────────────┤
│ ▾ Theme                      │
│ ┌─────┐┌─────┐┌─────┐        │
│ │thumb││thumb││thumb│  →     │
│ └─────┘└─────┘└─────┘        │
│ ▾ Colors (1)                 │
│  Accent   ┌──┐ [#5c7cfa  ✕]  │
│  Backgrnd ┌──┐ [#14171c   ]  │
│  Text     ┌──┐ [#eef1f5   ]  │
│  Border   ┌──┐ [#2b313b   ]  │
│ ▸ Shape & spacing            │
│ ▸ Typography                 │
│ [ </> Custom CSS ]           │
└──────────────────────────────┘
```

Mobile notes (all approaches share these behaviors):

- Sections are accordions. Where/Shape/Browsing stay compact; within Style, theme recipes and colors remain the lightweight 90% path.
- Theme thumbs scroll horizontally at ~140px each.
- Color rows stack full-width; the native color picker is a fine touch target.
- Sliders get ±step buttons at mobile widths for fat-finger safety? No — native range inputs are adequately sized on touch; don't invent control variants. Instead: the number input beside the slider is the precision path.
- Code mode at 360px: Monaco technically works but is miserable; show it anyway. Position per §1, with the final keyboard contract below.
- The preview frame min-height shrinks (currently `min-h-55` everywhere) — at 360px a 220px fixed preview is fine since vertical space is the constraint. In the keyboard-closed Design sheet, the sheet rests at half height and can expand; the canvas remains dominant.
- Mobile mode switching uses a compact current-mode pill: `● Design` or `Code ●`. Tapping switches mode and animates the knob/word. The visible label is only the current state; the accessible name states both state and destination, e.g. “Code mode active, switch to Design mode.”
- Mobile header actions are explicit Save plus a `⋮` overflow containing Discard and secondary actions. This supersedes older proposals that either hid the entire mode switch or kept a full-width Discard button at narrow widths.

**Final mobile keyboard contract (owner-approved):**

- Design mode, keyboard closed: canvas-first with a half-height control sheet.
- Design mode, keyboard open: the active input remains directly above the keyboard; unrelated controls collapse rather than creating nested scroll regions.
- Code mode, keyboard closed: the split preview/editor composition has more vertical room and can expose editor-local tools.
- Code mode, keyboard open: skinny global header (roughly 28–32px) flush to the top; live preview; exact 5px neutral dual-edge divider; Monaco taking all remaining space; keyboard. Preview guidance is `clamp(64px, 28%, 160px)` of post-keyboard space. The divider is visual only, never a button row, and is not widget-accent tinted.
- The outer designer must not become a scrolling page around scrolling inner regions. Preview and Monaco are sibling fixed-layout regions and may scroll only their own contents.
- The designer root must respond to visual-viewport/keyboard resizing. If the browser merely pushes the page upward, header/divider/cursor alignment drifts.
- Keyboard close preserves focus, selection, dirty state, preview position, route, and mode.

### 3.6 Where do Basics go in approach A?

Nowhere as a generic “Basics” tab. Widget **name**, **restrictedMessage**, and **copy embed** move to the widget **Settings**/install surfaces where they belong. Layout-facing **item count is the exception**: “include up to” and “visible at once” belong in the Designer because they are inseparable from shape, browsing, and type-aware layout. Legacy `maxItems` migrates into “include up to”; validation and payload-size/abuse caps still apply server-side. Settings keeps only a read-only count summary/deep link. Consequence: the save flow no longer juggles rename-then-config partial failures; designer Save remains a config-oriented call.

---

## 4. APPROACH B — Refined full-screen modal (evolved current model)

Keep the modal architecture, fix everything wrong with it. Layout inside the modal becomes side-by-side at wide widths rather than stacked.

### 4.1 B at 1280px

```
┌─ modal (full-viewport, no page visible behind) ────────────────────────────────┐
│ Customize — Spring Sale Banner          ● Unsaved changes    [Discard] [Save] ✕│
├──────────────────────┬─────────────────────────────────────────────────────────┤
│ [•Design•|Code]      │ [🖥][💻][📱]   bg: [Light▾]                              │
│ ┌─ Theme ──────────┐ │ ┌───────────────────────────────────────────────────────┐│
│ │ thumbs 2×2       │ │ │░░░░░┌──────────────────────────────┐░░░░░░░░░░░░░░░░││
│ └──────────────────┘ │ │░░░░░│        WIDGET IFRAME         │░░░░░░░░░░░░░░░░││
│ ┌─ Colors ─────────┐ │ │░░░░░└──────────────────────────────┘░░░░░░░░░░░░░░░░││
│ │ rows…            │ │ └───────────────────────────────────────────────────────┘│
│ └──────────────────┘ │  960px · midnight · 3 announcements                       │
│ ▸ Typography         │                                                         │
│ ▸ Layout             │                                                         │
├──────────────────────┴─────────────────────────────────────────────────────────┤
│ ⚠ Changes apply to your live embed when saved.                                 │
└────────────────────────────────────────────────────────────────────────────────┘
```

Essentially Approach A's layout trapped inside a modal. Differences from A:

- The persistent microcopy strip at the bottom ("applies to your live embed") — a modal has room for guardrails because it has no other jobs.
- Focus trap required; Escape/close confirms; heavier a11y engineering.
- The underlying tab remains a dead-end teaser page ("Active theme: X · Customize").

### 4.2 B at 768px — modal reverts to stacked (current geometry, refined)

```
┌─ modal ─────────────────────────────────┐
│ Customize — Spring…      ● [Discard][Save]✕
│ [🖥][💻][📱]  bg:[Light▾]  [Design|•Code•?]│
├──────────────────────────────────────────┤
│ PREVIEW (top ~45%)                       │
│  ┌────────────────────────────────────┐  │
│  │░┌──────────────┐░░░░░░░░░░░░░░░░░░│→ │
│  │░│   IFRAME     │░░░░░░░░░░░░░░░░░░│→ │
│  │░└──────────────┘░░░░░░░░░░░░░░░░░░│→ │
│  └────────────────────────────────────┘  │
├──────────────────────────────────────────┤
│ EDITOR (bottom ~55%, scrolls)            │
│ ▾ Theme   [thumbs, horizontal scroll]    │
│ ▸ Colors (1)                             │
│ ▸ Typography   ▸ Layout                  │
└──────────────────────────────────────────┘
```

### 4.3 B at 360px

Same stacked shape with mobile collapse; the key difference vs A is that everything lives in a modal shell: the close ×, the focus trap, the confirm-on-exit — all still present and correct, just cramped. Wireframe elided — same anatomy as 4.2 compressed, with Save kept visible and Discard in overflow, as in A-360.

```
┌────────────────────────────┐
│ Customize          ● [Save]│
├────────────────────────────┤
│ [🖥][💻][📱]   bg [Light▾]  │
│ ┌────────────────────────┐ │
│ │░┌───────────────┐░░░░░│→│
│ │░│   IFRAME      │░░░░░│→│
│ └────────────────────────┘ │
├────────────────────────────┤
│ ▾ Theme  [thumb][thumb] →  │
│ ▾ Colors (1)               │
│  Accent  ┌──┐ [#5c7cfa ✕]  │
│  …                           │
└────────────────────────────┘
```

### 4.4 B at 1920px

Modal maxes out at ~1600px wide centered (true full-screen at 1920 makes the preview stage comically wide and the eye-travel brutal); otherwise same as 1280 with dead space inside the stage. This exposes the modal's ceiling: the bigger the screen, the more the modal metaphor fights the content.

```
┌──────────────────────── viewport 1920 ─────────────────────────────────────────┐
│        ┌──────────────── modal ~1600, centered ────────────────┐               │
│        │ header …                                   [Save]  ✕  │               │
│        │ panel 360 │ stage: wide, widget centered in context   │               │
│        └───────────────────────────────────────────────────────┘               │
└────────────────────────────────────────────────────────────────────────────────┘
```

---

## 5. APPROACH C — Inline embedded designer (no modal, inside the tab)

The Design tab itself becomes the designer, but _within_ the widget-detail page chrome: the widget's tab bar (Overview · Content · Design · Sharing · Settings · Analytics) and the app shell stay visible. No route change, no modal — you arrive at the Design tab and you're already in the designer.

### 5.1 C at 1280px

```
┌────────────────────────────────────────────────────────────────────────────────┐
│ APP SHELL sidebar │ Spring Sale Banner                          [widget nav]   │
│                   │ [Overview][Content][•Design•][Sharing][Settings][Analytics]│
│                   ├────────────────────────────────────────────────────────────┤
│                   │ CONTROLS panel │ PREVIEW STAGE          ● Unsaved [D][Save]│
│                   │ (accordion)    │ (same as A)                                │
│                   │                │                                            │
└────────────────────────────────────────────────────────────────────────────────┘
```

The selling point: zero context switch — designing feels like editing the widget, not entering a tool. The problem, visible immediately: **three layers of chrome** (app sidebar + widget header + tab bar) consume ~200px of width and ~120px of height before the designer gets a pixel. The tab bar remaining visible is a liability: switching away with unsaved changes needs the same guard logic as modal-close, but now spread across every navigation affordance in the shell (`beforeunload`-ish router guards — React Router blockers, doable but real engineering, and easy to miss an escape path).

### 5.2 C at 360px

```
┌──────────────────────────┐
│ ☰  Spring Sale Banner    │
│ [Ov][Cont][•Dsn][Sh][…]→ │  ← tab bar scrolls; eats vertical space
├──────────────────────────┤
│ [🖥][💻][📱]   bg[Light▾]  │
│ ┌──────────────────────┐ │
│ │░┌─────────────┐░░░░░│→│
│ │░│   IFRAME    │░░░░░│→│
│ └──────────────────────┘ │
│ ▾ Theme                  │
│ ▾ Colors (1)             │
│        …                 │
│            ●   [Save]    │  ← save row scrolls away with content! Needs sticky
└──────────────────────────┘    footer bar — inside an already-chrome-heavy page
```

Critical flaw surfaced: save/discard must be **sticky** because the page scrolls — but the page already has a sticky app header and tab bar. Stacked sticky chrome on a 360px screen leaves ~40% viewport height for actual design work. Mitigation exists (collapse tab bar into a dropdown on this tab, sticky bottom action bar) but each mitigation makes the Design tab behave unlike every other tab — inconsistency cost.

### 5.3 C at 768 / 1920

768: same problems scaled; the tab chrome is proportionally less harmful but the sticky-action-bar problem persists. 1920: inline designer gets plenty of room — best case for C — but at that point it is visually indistinguishable from Approach A except that A has cleaner wayfinding (a dedicated route with a back link vs a tab that behaves unlike its siblings).

Wireframes for these two elided: same anatomy, the delta is chrome density, which is the point being made.

---

## 6. Comparison

| Criterion | A — dedicated route | B — refined modal | C — inline tab |
| --- | --- | --- | --- |
| Desktop editing UX (1280) | **Best**: side-by-side, both scroll independently, room to grow | Good: same layout but capped by modal ceiling | Good, but chrome-stacked |
| 1920 behavior | Scales cleanly; optional context rail | Modal must cap width; dead chrome | Scales, but converges to A anyway |
| Mobile 360 | Fixed canvas-first composition; half-height Design sheet; exact keyboard-open Code contract; Save visible | Same layout possible but modal + focus trap on mobile is fragile | Worst: triple chrome, sticky-bar conflicts |
| Wayfinding/mental model | "The designer is a place" — deep-linkable, refreshable, back-button works | "A tool you open" — no URL, refresh loses your place, Escape closes | "Just another tab" — but must break tab conventions to work |
| Dirty-guard complexity | Router blocker on one route — single choke point | Existing close/discard confirm — already built | Router guards across ALL shell navigation — hardest |
| Accessibility engineering | Normal page semantics; no focus trap needed | Focus trap + modal a11y required (exists, but must be maintained) | No trap, but sticky/stacked landmark chaos |
| Implementation cost | Medium-high: new route, move Basics out, reuse all editor/preview internals | **Lowest**: internals unchanged; reskin nav, editor, preview; add contexts | Medium: chrome negotiation, sticky bars, router guards |
| Migration of existing bits | Reuses state/sync/preview/security machinery; renderer contract evolves for type-aware layouts and browsing | Same reuse | Same reuse |
| Failure risk | Choosing IA change (Basics migration) users must learn | Ships fastest, but locks in the modal ceiling for another cycle | Interaction-edge-case whack-a-mole |
| Extensibility (theme catalog growth, more widget types) | Room for left-panel growth, catalogs, per-type sections | Constrained — every addition fights modal space | Room, but further diverges from sibling tabs |

Honest note on B: it is the cheap path and the current internals are already solid — if the overhaul budget collapses, B is the fallback that still fixes the worst UX sins (text-only themes, bare hex inputs, icon-only save, no preview contexts). But it preserves the structural awkwardness: a dead-end tab whose only job is a button, a non-deep-linkable tool, modal-on-mobile fragility.

---

## 7. Recommendation

**Approach A — the dedicated designer route — with B's internals transplanted into it.**

Concretely:

1. `/widgets/:widgetId/design` becomes the designer itself (side-by-side at ≥1024px; below that, canvas-first with a half-height Design control sheet and honest horizontal-scroll preview stage).
2. Reuse the good machinery — `useDesignerState`, `codeSync.ts`, the `preview.ts` document builder, and the sandboxed-iframe security model. The runtime renderer/payload contract must evolve for type-aware layout presets, browsing state/markup, shell placement, and dual item counts; it is not “untouched.”
3. Reskin/rebuild around placement-first organization (`where → shape → browsing → style`): recipes as a starting strip, type-aware visual layout presets, Designer-owned count controls, visual theme gallery, slider+number size controls, always-on color swatches, per-token reset + override dots, curated font select, stage chrome, and a header with labeled Save/Discard, dirty pill, `Cmd/Ctrl+S`, and `beforeunload` guard.
4. Progressive disclosure instead of a simple/advanced mode split: placement/shape/browsing decisions lead, style remains lightweight, typography/spacing details accordion, and Code mode is the explicit power path with warning strip, invalid-CSS status, selector reference/insertion, compiled-CSS view, `--aw-*` autocomplete, host-affecting CSS warnings, and "preview without custom CSS" bisect toggle.
5. Migrate Basics (name, restrictedMessage, embed copy) out of the designer, migrate legacy `maxItems` into Designer-owned “include up to,” add type/layout-aware “visible at once,” and keep Settings to a read-only count summary/deep link — one config-oriented persistence call, no rename partial-failure matrix.
6. Mobile position per §1 and §3.5: full simple-path support on phones; compact current-mode pill; fixed half-height Design sheet; exact keyboard-open Code composition; no feature is desktop-only.

**Why not B:** it saves maybe 30% of the implementation cost but keeps the modal ceiling, the non-deep-linkable tool, and the dead-end tab — the redesign would need redoing the moment the theme catalog or widget-type count grows. The cost delta is small precisely because B and A share every internal module; what A buys over B is structural, and structure is the thing that can't be incrementally fixed later.

**Why not C:** it must violate its own tab conventions (sticky actions, nav guards, chrome collapse) to function, producing a surface that is simultaneously the most complex to build and the most inconsistent to use. Inline editing is the right instinct for _content_; design is a focused task that benefits from a dedicated space.

**Phasing suggestion** (if budget requires): Phase 1 ships B-quality _controls_ inside A's architecture — i.e., build the route and panel first even if the theme mini-previews and context rail slip to phase 2. Do not phase it as "polish the modal first, migrate later" — that pays the migration cost twice.

---

## 8. Acceptance-relevant notes for the implementation stories

- Semantic tokens only (`bg-surface`, `border-border`, `text-muted`…); the preview context colors are NOT dashboard theme colors — they're a simulation of customer sites, so they take fixed literal values inside the iframe stage only. Document this exception explicitly or lint rules will fight it.
- Dashboard dark mode: all chrome (panel, stage surround outside the context area, Monaco) follows dashboard theme. The widget iframe never does — it renders the widget's own tokens. This independence must be visually obvious (the stage surround makes the boundary clear).
- Reduced motion: disable the viewport-width transition animation; auto-rotate is off by default, advanced-only, never the only navigation, pauses on hover/focus, and respects reduced motion.
- Focus: radiogroup keyboard behavior for theme gallery and viewport/context switchers; browsing controls are keyboard-operable (arrows/dots and Blog/FAQ expand-collapse); the compact mobile mode toggle accessible name includes current mode and destination; no focus trap in the routed design; `Cmd/Ctrl+S` saves; Escape does nothing destructive in a routed page (contrast with modal B).
- Mobile keyboard: verify visual-viewport resizing rather than page push; keyboard close preserves focus, Monaco selection, dirty state, preview position, route, and mode.
- Empty-content widgets: preview shows the renderer's real empty state (already correct via `data-announceit-state="empty"`) — additionally offer a "preview with sample content" toggle so users can design before writing their first announcement. Small, high-value addition not present today; flag for the stories.
- Restricted-state preview: the `restrictedMessage` config lives in Settings after the migration, but a preview-of-restricted-state toggle in the designer is a plausible future addition — note it in the spec as a non-goal for v1 of the redesign.
