---
title: 'UI Overhaul 01 — App Shell + Primary Navigation'
---

# UI Overhaul 01 — App Shell + Primary Navigation

> ## Decided direction (owner-approved)
>
> - **Collapsible rail sidebar** (264px expanded / 76px rail) + **mobile bottom nav** (Overview/Widgets/Content/Account) + user menu top-right — Approach B below, minus one part.
> - The drill-in **"Current widget" sidebar section is DEFERRED** — not built in v1. The widget page no longer has tabs at all (see `04-widget-detail.md`), so the premise of mirroring widget navigation in the sidebar no longer applies; revisit only if users get lost.
>
> Superseded below: everything about the drill-in section as a near-term deliverable, including the "P0 or fast-follow drill-in" scope note and the widget-tab mirroring. Also note: the widget-detail route inventory in §1 lists the old six tab segments — the end-state routes are `/widgets/:id` (+ `/setup`, `/design`, `/settings`); see `04-widget-detail.md`. Still binding: rail/bottom-nav layouts, grouping, user menu, active states, keyboard/focus behavior, and the acceptance implications.

---

ASCII layout exploration for the customer dashboard shell. This document is design-only: no HTML, CSS, or implementation is proposed here beyond behavioral and primitive implications.

## 1. Inputs and current-state constraints

### Current implementation

- `apps/dashboard/src/components/AppShell.tsx` already uses a desktop left rail at `md+` and a mobile bottom nav, but it is visually thin and structurally flat.
- The desktop rail is fixed at `w-60` (240px), has no grouping, icons, collapse behavior, footer utilities, or widget-context awareness.
- The mobile bottom nav contains Overview, Widgets, Content, and Account. Analytics and Billing are currently omitted from mobile primary navigation.
- The top bar exposes the user email and a bare Sign out button. This should become a compact user menu; sign out should not compete visually with primary page actions.
- `Page` already owns the page title/subtitle/actions row, so the shell header should not duplicate page headings. It should carry wayfinding, utilities, and account controls only.

### Route inventory the shell must serve

Top-level authenticated routes:

- `/overview`
- `/widgets`
- `/content`
- `/analytics`
- `/billing`
- `/account`

Widget-detail routes:

- `/widgets/:widgetId/overview`
- `/widgets/:widgetId/content`
- `/widgets/:widgetId/design`
- `/widgets/:widgetId/analytics`
- `/widgets/:widgetId/sharing`
- `/widgets/:widgetId/settings`

Auth routes are outside the authenticated shell and are not considered here.

### Existing primitive inventory relevant to the shell

Available primitives include Button, Badge, Dialog, Input, Select, Tabs, Skeleton, EmptyState, AlertBanner, and related form/feedback components.

Missing primitives directly implied by the shell redesign:

- Sidebar / NavItem
- UserMenu / Avatar
- Drawer or sheet primitive for mobile navigation
- Breadcrumbs or a lighter BackLink pattern
- Tooltip for icon-only rail navigation
- Overflow/dropdown menu shared with or replacing the dashboard-local KebabMenu

## 2. Shared design baseline

### Breakpoints

Use the existing mobile-first Tailwind mental model, with behavior changes at these widths:

| Range | Name in this document | Shell posture |
| --- | --- | --- |
| `0-767px` | Phone | No persistent desktop sidebar. Either drawer or bottom nav depending on approach. |
| `768-1023px` | Tablet | Narrow sidebar/rail or compact top navigation. Content must remain usable in the remaining width. |
| `1024-1439px` | Desktop | Full navigation shell. 1280px is the key design width. |
| `1440px+` | Wide | Navigation does not keep growing; content centers within a max width. 1920px is the key wide width. |

These are behavioral breakpoints, not requests for new token names.

### Shared dimensions

| Element | Proposed dimension |
| --- | --- |
| Mobile top bar | 56px tall |
| Tablet/desktop top bar | 64px tall |
| Expanded sidebar | 264px in collapsible approaches; 232-240px in the fixed classic approach |
| Icon rail | 76px wide, with 44px minimum target size for every icon button |
| Mobile bottom nav | 64px tall plus `safe-area` bottom inset |
| Mobile drawer | `min(320px, 85vw)`; at 360px this is 306px, leaving a visible 54px scrim edge |
| Standard content measure | existing `--container-app` max width, 1080px |
| Designer/content-heavy exception | existing wider designer container may remain 1200px where already required |

### Semantic color use

Only semantic tokens are used. Structural surfaces should be limited to:

- `bg-canvas` for the application background
- `bg-surface` for the sidebar, drawer, cards, menus, and active navigation background
- `border-border` for separators
- `text-foreground` for primary text
- `text-muted` for inactive/meta text
- `primary` for active accents, focus outlines, and key selected states
- `danger` only for destructive actions, not for sign out

Dark mode is not a separate layout. Every frame below relies on token inversion through the existing `--ai-*` token system. No frame depends on a light-only shadow, hard-coded palette color, or color-only meaning.

### Navigation inventory and grouping

Recommended grouping for expanded navigation:

```text
MAIN
  Overview       /overview      account health, onboarding, recent activity
  Widgets        /widgets       widget instances
  Content        /content       cross-widget publishing hub
  Analytics      /analytics     account-level measurement

WORKSPACE
  Billing        /billing       plan, usage, payment state
  Account        /account       profile, security, sessions
```

Rationale:

- Overview, Widgets, Content, and Analytics are operational product navigation.
- Billing and Account are workspace/administration navigation.
- Collaborators intentionally do not become top-level navigation; collaboration is widget-scoped and belongs under widget Sharing.
- Widget-detail sections are not top-level items. They are contextual child navigation under the Widgets branch.

On mobile, the existing end-state mobile IA remains valid for the recommended direction: Overview, Widgets, Content, and Account are the core destinations. Analytics and Billing should be reachable from Account and/or the user menu rather than crowding the bottom bar. One exploratory approach below tests a More sheet as a scalable alternative.

### Shared placement decisions

- **Logo/product name:** lives at the top of the expanded left sidebar when one exists. On phone, where the sidebar is not persistent, the product name appears in the top bar. In icon-rail mode, the full wordmark becomes an `A` monogram/brand mark linking to Overview.
- **User menu:** lives at the right end of the top bar on every viewport. It is triggered by an avatar or initials plus a visually hidden user name/email. The menu contains Account settings, Billing shortcut where useful, Help/feedback where not otherwise present, a divider, then Sign out.
- **Sign out:** inside the user menu, separated by a divider. It should use normal foreground text or emphasis, not `danger`; signing out is not destructive.
- **Active route indication:** never color alone. Use a combination of active surface background, a 3px primary leading indicator or underline, stronger foreground/primary text, and `aria-current`.
- **Help/docs/feedback:** not primary product navigation. Place behind a Help menu or footer utility. If a non-production environment badge is ever needed, place it next to the product mark or at the left side of the utility top bar; never in the customer navigation list.

### Keyboard and focus baseline

1. First tab stop is a visible-on-focus `Skip to main content` link.
2. Desktop focus order: skip link -> brand -> primary nav -> contextual widget nav if present -> sidebar footer/collapse controls -> top-bar utilities -> user menu -> page content.
3. Mobile bottom-nav order should match the visual order: top bar -> page content -> bottom nav. Because long pages can make bottom nav late in the tab order, provide both `Skip to main content` and `Skip to navigation` skip links.
4. A modal drawer or More sheet traps focus while open. Escape closes it. Focus returns to the trigger. The background is inert while open.
5. Icon-only buttons need accessible names. Tooltips are supplementary, never the only label.
6. Focus outlines use the semantic primary token and must remain visible in dark mode.
7. Drawer/rail motion respects reduced-motion preferences.

### ASCII legend

```text
[#]  active navigation item: primary leading bar + surface background + strong text
[ ]  inactive navigation item
[@]  user menu / avatar button
[?]  help, docs, or feedback menu
[<]  back or collapse control
[x]  close control
::   divider or resize/collapse affordance
```

Diagrams are proportionally scaled to remain readable; annotations carry the real pixel dimensions.

---

# Approach A — Classic fixed left sidebar

## Concept

This is the straightforward execution of the product owner's request: a clean, persistent left bar. It uses familiar dashboard anatomy, keeps labels visible whenever the sidebar exists, and avoids collapse-state complexity.

- Phone: sidebar becomes a modal drawer opened from the top-left menu button.
- Tablet and wider: fixed expanded sidebar remains visible.
- Widget-detail navigation stays inside the content area as horizontal route tabs.
- This is the lowest-risk interpretation of the request, but not necessarily the best use of tablet or wide-screen space.

## Dimensions and responsive behavior

| Viewport | Sidebar | Top bar | Mobile nav | Content behavior |
| --- | --- | --- | --- | --- |
| 360px | Hidden; 306px modal drawer when open | 56px | None | Full-width content with 16px side padding |
| 768px | Fixed expanded, 232px | 64px | None | 536px remaining column before padding |
| 1280px | Fixed expanded, 240px | 64px | None | 1040px remaining column before padding |
| 1920px | Fixed expanded, 240px | 64px | None | 1680px remaining; content centers at max 1080px |

## 360px phone — drawer closed

```text
Viewport: 360px wide, height variable
Sidebar: hidden
Top bar: 56px
Content padding: 16px

+--------------------------------------+
| [menu] AnnounceIt                [@] |  56px, bg-canvas, border-bottom
+--------------------------------------+
|                                      |
| Overview                             |  Page-owned h1/actions
| Account health and recent activity   |
|                                      |
| +----------------------------------+ |
| |                                  | |
| |        page content              | |  bg-canvas; cards use bg-surface
| |        full width                | |
| |                                  | |
| +----------------------------------+ |
|                                      |
| +----------------------------------+ |
| |        page content              | |
| +----------------------------------+ |
|                                      |
+--------------------------------------+

Behavior:
- [menu] opens the navigation drawer.
- [@] opens user menu; Sign out is inside it.
- No persistent bottom bar in this approach.
```

## 360px phone — drawer open

```text
Viewport: 360px
Drawer width: min(320px, 85vw) = 306px
Visible scrim edge: 54px

+----------------------------+---------+
| AnnounceIt             [x] |  scrim  |
+----------------------------+  dimmed |
| MAIN                       |  main   |
| [#] Overview               |  inert  |
| [ ] Widgets                |         |
| [ ] Content                |         |
| [ ] Analytics              |         |
|                            |         |
| WORKSPACE                  |         |
| [ ] Billing                |         |
| [ ] Account                |         |
|                            |         |
| ::                         |         |
| [?] Help & feedback        |         |
+----------------------------+---------+

Behavior:
- Drawer slides over content; content does not resize.
- Focus moves into drawer on open and is trapped until close.
- Escape, scrim click, [x], or selecting a route closes it.
- Focus returns to [menu].
- Active item uses surface fill + 3px primary leading indicator + stronger text.
```

## 768px tablet

```text
Viewport: 768px
Sidebar: fixed 232px, always expanded
Main column: 536px
Top bar: 64px

+--------------+---------------------------------------------+
|              | breadcrumb/context                    [@]   | 64px
| AnnounceIt   +---------------------------------------------+
|              |                                             |
| MAIN         | Page title/actions                          |
| [#] Overview |                                             |
| [ ] Widgets  | +-----------------------------------------+ |
| [ ] Content  | |                                         | |
| [ ] Analytics| |            page content                 | |
|              | |            488px max after padding       | |
| WORKSPACE    | |                                         | |
| [ ] Billing  | +-----------------------------------------+ |
| [ ] Account  |                                             |
|              | +-----------------------------------------+ |
| ::           | |            page content                 | |
| [?] Help     | +-----------------------------------------+ |
+--------------+---------------------------------------------+

Width budget:
- 232px sidebar + 536px main = 768px.
- With 24px page padding both sides, content column is about 488px.
- No collapse control exists in this approach.
```

## 1280px desktop

```text
Viewport: 1280px
Sidebar: fixed 240px
Main column: 1040px
Top bar: 64px

+--------------+---------------------------------------------------+
|              | Widgets / Holiday Sale Banner               [@]   |
| AnnounceIt   +---------------------------------------------------+
|              |                                                   |
| MAIN         | Holiday Sale Banner      [Publish][Design][Embed] |
| [ ] Overview | draft  announcement                               |
| [#] Widgets  |                                                   |
| [ ] Content  | Overview Content Design Analytics Sharing Settings|
| [ ] Analytics| ^ active tab = primary underline + strong weight   |
| WORKSPACE    |                                                   |
| [ ] Billing  | +-----------------------------------------------+ |
| [ ] Account  | |                                               | |
|              | |             widget detail content             | |
| ::           | |             usable width about 976px          | |
| [?] Help     | |                                               | |
|              | +-----------------------------------------------+ |
+--------------+---------------------------------------------------+

Notes:
- Sidebar remains global. It does not gain widget-detail child items.
- Widgets remains visually active as the parent route while a detail route is open.
- The horizontal detail tab strip scrolls if needed.
```

## 1920px wide

```text
Viewport: 1920px
Sidebar: fixed 240px
Main region: 1680px
Standard content measure: max 1080px centered inside main region

+--------------+---------------------------------------------------------------+
|              | breadcrumb/context                                      [@]   |
| AnnounceIt   +---------------------------------------------------------------+
|              |                                                               |
| MAIN         |       +---------------------------------------------+         |
| [#] Overview |       |                                             |         |
| [ ] Widgets  |       |       centered content, max 1080px          |         |
| [ ] Content  |       |                                             |         |
| [ ] Analytics|       +---------------------------------------------+         |
|              |                                                               |
| WORKSPACE    |       +---------------------------------------------+         |
| [ ] Billing  |       |                                             |         |
| [ ] Account  |       |       centered content                       |         |
|              |       |                                             |         |
| ::           |       +---------------------------------------------+         |
| [?] Help     |                                                               |
|              |       <- about 300px flexible gutter inside main ->            |
|              |       Blank space remains bg-canvas; it is intentional.        |
+--------------+---------------------------------------------------------------+

Width math:
- 1920 - 240 sidebar = 1680px main region.
- 1680 - 1080 content = 600px total flexible gutter.
- At standard padding, visual gutters are roughly 300px per side.
```

## Navigation and widget drill-in behavior

- The sidebar never gains a contextual widget section. It stays stable and predictable.
- Entering a widget detail route marks Widgets as the active parent.
- The widget name, badges, primary actions, and six detail sections stay in the content header.
- Back navigation is supplied by a breadcrumb such as `Widgets / Holiday Sale Banner` in the utility top bar and, on phone, a compact back link above the widget title.
- The horizontal widget tab strip remains the canonical detail navigation on all viewport widths.
- This is simple but duplicates no navigation roles; it also misses an opportunity to use the sidebar for hierarchy.

## Mobile behavior

- The left sidebar does not stay visible on phone.
- It becomes a modal drawer. There is no bottom navigation.
- This is consistent with the fixed-sidebar mental model but weaker for the product's phone-first publishing promise because every core navigation change requires opening the drawer.

## Help, docs, feedback, and environment affordances

- Help & feedback is a low-emphasis sidebar footer item at tablet and wider.
- On phone it is at the bottom of the drawer.
- Docs can be nested inside that Help menu rather than adding another primary item.
- A non-production environment badge, if ever exposed, belongs next to the wordmark in the sidebar/top bar rather than in navigation.

## Strengths

- Closest match to the owner's literal request.
- Lowest implementation cost and lowest interaction complexity.
- Labels are always visible when space allows; no tooltip dependency.
- Very predictable active-route behavior.

## Tradeoffs

- Phone navigation is slower and less thumb-friendly than bottom navigation.
- A fixed 232-240px bar consumes 30% of a 768px tablet viewport.
- Does not use the sidebar to clarify widget hierarchy.
- At wide widths, the fixed bar plus centered content can feel empty rather than intentionally composed.

---

# Approach B — Collapsible rail sidebar with contextual widget drill-in

## Concept

This refines the owner's request rather than merely executing it. The left bar remains the primary shell, but it adapts to available space:

- Desktop: expanded by default at 264px; user can collapse it to a 76px icon rail.
- Tablet: persistent 76px rail; expansion is temporary and overlays content.
- Phone: no sidebar; use a thumb-friendly bottom navigation bar for the core publishing loop.
- Widget detail: expanded desktop sidebar gains a `Current widget` contextual section; smaller widths keep the existing horizontal detail sections in content.

This best matches the existing end-state spec: desktop left sidebar plus top bar, sidebar collapsible and expanded by default, mobile bottom nav.

## Dimensions and responsive behavior

| Viewport | Sidebar | Top bar | Mobile nav | Content behavior |
| --- | --- | --- | --- | --- |
| 360px | Hidden | 56px | 64px bottom nav + safe-area inset | Full-width content, 16px padding |
| 768px | 76px rail; optional 264px overlay expansion | 64px | None | 692px remaining column before padding |
| 1280px | 264px expanded default; 76px collapsed user state | 64px | None | 1016px expanded or 1204px collapsed before padding |
| 1920px | Same widths; preference persists | 64px | None | Content centers at max 1080px |

## 360px phone — bottom nav shell

```text
Viewport: 360px
Top bar: 56px
Bottom nav: 64px + safe-area inset
Bottom items: 4 x 90px target columns

+--------------------------------------+
| AnnounceIt                       [@] | 56px
+--------------------------------------+
|                                      |
| Content                              | Page-owned title/actions
| Publish across your widgets          |
|                                      |
| +----------------------------------+ |
| |                                  | |
| |       scrollable page content    | |
| |                                  | |
| +----------------------------------+ |
|                                      |
| +----------------------------------+ |
| |       scrollable page content    | |
| +----------------------------------+ |
|                                      |
+--------------------------------------+
|  Overview   Widgets   Content  Acct  | 64px + safe area
+--------------------------------------+

Behavior:
- Bottom nav is sticky/fixed at the bottom and uses bg-canvas + border-top.
- Each target is at least 44px tall; here each column is about 90px wide.
- Active item uses primary icon/label plus a small primary top indicator.
- Analytics and Billing are intentionally not bottom-bar items; they are reachable
  through Account and the user menu because publishing destinations are the
  primary mobile workflow.
```

## 360px phone — widget detail navigation

```text
Viewport: 360px
Route: /widgets/abc123/content

+--------------------------------------+
| [<] Widgets                      [@] | compact back/context row, 56px
+--------------------------------------+
| Holiday Sale Banner                  |
| announcement  draft                  |
| [Publish] [Design] [Copy embed]      |
|                                      |
| Overview  Content  Design  Analytics | horizontal scroll
|           -------                    | active = primary underline
|           ^                          |
|           scrolls left/right; all    |
|           six sections remain in DOM |
|                                      |
| +----------------------------------+ |
| |       widget content editor       | |
| +----------------------------------+ |
+--------------------------------------+
|  Overview   Widgets   Content  Acct  |
+--------------------------------------+

Behavior:
- Back row returns to /widgets without relying on browser history.
- Widget sections stay in content because there is no sidebar on phone.
- Bottom nav remains available; Widgets is the active parent.
```

## 768px tablet — persistent icon rail

```text
Viewport: 768px
Rail: 76px
Main column: 692px
Top bar: 64px

+------+-----------------------------------------------------------+
| [A]  | breadcrumb/context                                  [@]   |
+------+-----------------------------------------------------------+
|      |                                                           |
| [ov] | Page title/actions                                        |
| [#wd]|                                                           |
| [ct] | +-------------------------------------------------------+ |
| [an] | |                                                       | |
|      | |                  page content                         | |
| ---- | |                  about 644px after padding             | |
| [bl] | |                                                       | |
| [ac] | +-------------------------------------------------------+ |
|      |                                                           |
| [::] | expand/collapse control                                   |
| [?]  | help                                                      |
+------+-----------------------------------------------------------+

Behavior:
- Rail is always visible at this width.
- Labels are visually hidden, not removed from the accessible name.
- Hover/focus may show a tooltip, but the button still has an accessible label.
- [::] opens a temporary expanded 264px navigation panel over the content.
- No persistent bottom nav on tablet.
```

## 768px tablet — temporary expanded overlay

```text
Viewport: 768px
Expanded panel: 264px overlay
Scrim covers remaining 504px

+--------------------------+---------------------------------------+
| AnnounceIt           [<] | scrim / dimmed main content           |
+--------------------------+                                       |
| MAIN                     |                                       |
| [#] Widgets              |                                       |
| [ ] Content              |                                       |
| [ ] Analytics            |                                       |
|                          |                                       |
| WORKSPACE                |                                       |
| [ ] Billing              |                                       |
| [ ] Account              |                                       |
|                          |                                       |
| ::                       |                                       |
| [?] Help & feedback      |                                       |
+--------------------------+---------------------------------------+

Behavior:
- Expansion overlays rather than pushing content; this avoids layout jumps on tablet.
- Escape, scrim click, route selection, or the collapse control closes it.
- Focus is trapped while the overlay is modal.
```

## 1280px desktop — expanded with current-widget section

```text
Viewport: 1280px
Sidebar expanded: 264px
Main column: 1016px
Route: /widgets/abc123/design

+----------------+-----------------------------------------------+
|                | Widgets / Holiday Sale Banner           [@]   |
| AnnounceIt     +-----------------------------------------------+
|                |                                               |
| MAIN           | Holiday Sale Banner   [Publish][Design][...]  |
| [ ] Overview   | announcement  draft                           |
| [#] Widgets    |  ^ active parent                              |
| [ ] Content    | +-------------------------------------------+ |
| [ ] Analytics  | |                                           | |
|                | |           design tab content              | |
| CURRENT WIDGET | |           no duplicate horizontal tabs    | |
| < All widgets  | |                                           | |
| Holiday Sale.. | +-------------------------------------------+ |
|   [ ] Overview |                                               |
|   [ ] Content  |                                               |
|   [#] Design   |  ^ active exact section                       |
|   [ ] Analytics|                                               |
|   [ ] Sharing  |                                               |
|   [ ] Settings |                                               |
|                |                                               |
| WORKSPACE      |                                               |
| [ ] Billing    |                                               |
| [ ] Account    |                                               |
|                |                                               |
| [::] Collapse  |                                               |
| [?] Help       |                                               |
+----------------+-----------------------------------------------+

Clarified expanded-sidebar hierarchy (not to scale):

MAIN
  Overview
  Widgets                    active parent
  Content
  Analytics

CURRENT WIDGET
  < All widgets              back to /widgets
  Holiday Sale Banner        truncated to 1-2 lines, full name accessible
    Overview
    Content
    Design                   active exact section
    Analytics
    Sharing
    Settings

WORKSPACE
  Billing
  Account
```

Behavior notes:

- The `Current widget` block appears only on `/widgets/:widgetId/*` routes.
- At desktop-expanded width it replaces the in-content horizontal tab strip; the same route segments are used either way.
- Widgets remains marked as the active parent, while the exact widget section receives the strongest active style and `aria-current="page"`.
- `< All widgets` is always visible before the section list, so exiting detail never depends on browser history.
- Long widget names wrap to two lines or truncate with an accessible full name.
- If permissions hide a capability, the route may still exist but action buttons remain permission-gated as they are today; navigation visibility should not become the authorization boundary.

## 1280px desktop — collapsed rail state

```text
Viewport: 1280px
Sidebar collapsed: 76px
Main column: 1204px

+----+-----------------------------------------------------------------+
| [A]| Widgets / Holiday Sale Banner                             [@]   |
+----+-----------------------------------------------------------------+
|    |                                                                 |
| ov | Holiday Sale Banner             [Publish][Design][Embed]        |
|#wd |                                                                 |
| ct | Overview | Content | Design | Analytics | Sharing | Settings    |
| an |            horizontal tabs return when sidebar is collapsed      |
|    |                                                                 |
| -- | +-------------------------------------------------------------+ |
| bl | |                                                             | |
| ac | |                    wider detail content                     | |
|    | |                    about 1140px after padding                | |
| :: | |                                                             | |
| ?  | +-------------------------------------------------------------+ |
+----+-----------------------------------------------------------------+

Behavior:
- Collapse is an explicit user control and persists locally or in user preference.
- In collapsed mode the in-content horizontal widget sections return to avoid a
  flyout-only dependency.
- Hovering/focusing the Widgets icon may open a non-modal flyout with the current
  widget sections as a shortcut, but touch and keyboard users are never required
  to use it.
```

## 1920px wide — expanded preference

```text
Viewport: 1920px
Sidebar expanded: 264px
Main region: 1656px
Content measure: max 1080px centered

+----------------+-------------------------------------------------------+
|                | breadcrumb/context                              [@]   |
| AnnounceIt     +-------------------------------------------------------+
|                |                                                       |
| MAIN           |       +-------------------------------------+         |
| [#] Overview   |       |                                     |         |
| [ ] Widgets    |       |   centered content, max 1080px      |         |
| [ ] Content    |       |                                     |         |
| [ ] Analytics  |       +-------------------------------------+         |
|                |                                                       |
| WORKSPACE      |       +-------------------------------------+         |
| [ ] Billing    |       |                                     |         |
| [ ] Account    |       |   centered content                   |         |
|                |       |                                     |         |
| [::] Collapse  |       +-------------------------------------+         |
| [?] Help       |                                                       |
+----------------+-------------------------------------------------------+

Width math:
- 1920 - 264 = 1656px main region.
- 1656 - 1080 = 576px total flexible gutter.
- Collapsed preference would instead free another 188px, but the content still
  caps at 1080px; the extra space becomes symmetric white space.
```

## Navigation and widget drill-in behavior

- The sidebar gains a contextual `Current widget` section only when expanded and only within the Widgets branch.
- On phone, tablet rail, and collapsed desktop rail, widget sections remain a horizontal in-content navigation strip.
- This creates one canonical route model but two responsive presentations of it.
- Backing out is explicit through `< All widgets` in expanded sidebar mode or `< Widgets` in the mobile/tablet content header.
- The contextual block scales reasonably to multiple widget types because the six sections are already widget-agnostic.

## Mobile behavior

- The sidebar does not stay visible on phone.
- This approach intentionally uses a bottom nav rather than a drawer because the product promise is phone-first publishing.
- The bottom nav keeps the four core mobile destinations from the existing end-state IA: Overview, Widgets, Content, Account.
- Analytics and Billing remain reachable but secondary on phone.

## Help, docs, feedback, and environment affordances

- Expanded sidebar footer contains a collapse control and Help & feedback.
- Collapsed rail uses icon buttons with accessible labels.
- On phone, Help/feedback can live inside the user menu; it does not deserve a bottom-nav slot.
- Environment badges belong next to the wordmark or monogram, not in the navigation list.

## Strengths

- Honors the requested left bar while adapting to real viewport constraints.
- Strong phone UX through bottom navigation.
- Scales better than fixed labels as additional nav items or widget types arrive.
- Uses the sidebar hierarchy to clarify widget drill-in without introducing a second permanent panel.
- Collapse state gives power users more working room on desktop.

## Tradeoffs

- Medium implementation cost: collapse persistence, tooltips/flyouts, drawer behavior, bottom nav, and contextual section rendering.
- Responsive switching between sidebar section nav and horizontal detail tabs needs careful accessibility testing.
- Icon-only navigation can reduce discoverability if labels and tooltips are poorly executed.

---

# Approach C — Slim top navigation plus contextual side panel

## Concept

This approach intentionally challenges the assumption that a permanent full left sidebar is the best shell for AnnounceIt today.

The argument for it:

- There are only six top-level destinations.
- The product philosophy is publishing-first, so persistent global navigation should consume as little space as possible.
- Hierarchy is only deep inside a widget detail route. A side panel is most valuable there, not necessarily everywhere.

Structure:

- Phone: compact top bar plus bottom nav with a More sheet.
- Tablet/desktop/wide: slim horizontal top navigation across the full width.
- Widget detail routes: a contextual left panel appears inside the content area with Back, widget identity, and the six widget sections.
- Non-detail routes: no left panel, so content gets the full width.

This is not the safest match to the owner's literal request, but it is worth reviewing because it reserves left-side navigation for actual depth rather than using it merely because dashboards often do.

## Dimensions and responsive behavior

| Viewport | Global navigation | Context panel | Mobile nav | Content behavior |
| --- | --- | --- | --- | --- |
| 360px | Top bar only | Hidden on detail; horizontal sections instead | 64px bottom nav + safe area | Full width |
| 768px | 64px horizontal header nav | 208px on widget detail | None | Remaining width fluid |
| 1280px | 64px horizontal header nav | 232px on widget detail | None | Fluid content up to 1200px shell measure |
| 1920px | 64px horizontal header nav | 232px on widget detail | None | Centered max 1200px composition |

## 360px phone

```text
Viewport: 360px
Top bar: 56px
Bottom nav: 64px + safe-area inset
Bottom items: 5 x 72px target columns

+--------------------------------------+
| AnnounceIt                       [@] | 56px
+--------------------------------------+
|                                      |
| Widgets                              |
| Manage embeddable widgets            |
|                                      |
| +----------------------------------+ |
| |       widget list/cards           | |
| +----------------------------------+ |
|                                      |
| +----------------------------------+ |
| |       widget list/cards           | |
| +----------------------------------+ |
|                                      |
+--------------------------------------+
| Overv..  Widgets  Content  Acct More | 64px + safe area
+--------------------------------------+

Behavior:
- Overview, Widgets, Content, and Account are direct core destinations.
- More is a fifth slot in this exploration to test scalability.
```

## 360px phone — More sheet open

```text
Viewport: 360px
Sheet height: content-dependent, max about 70vh
Scrim: rest of viewport

+--------------------------------------+
|                                      |
|             dimmed page              |
|                                      |
+--------------------------------------+
| More                             [x] |
+--------------------------------------+
| Analytics                            |
| Billing                              |
| Help & feedback                      |
+--------------------------------------+

Behavior:
- Sheet traps focus while open; Escape/scrim/[x] close it.
- Focus returns to the More bottom-nav button.
- If the current route is Analytics or Billing, the More bottom item gets a
  secondary active parent style while the exact item is active in the sheet.
```

## 360px phone — widget detail without side panel

```text
+--------------------------------------+
| [<] Widgets                      [@] |
+--------------------------------------+
| Holiday Sale Banner                  |
| announcement  active                 |
| [Publish] [Design] [Copy embed]      |
|                                      |
| Overview  Content  Design  Analytics |
| horizontal scroll, active underline  |
|                                      |
| +----------------------------------+ |
| |       selected section content    | |
| +----------------------------------+ |
+--------------------------------------+
| Overv..  Widgets  Content  Acct More |
+--------------------------------------+

Behavior:
- No contextual side panel at this width.
- Back link is explicit.
- Bottom nav remains visible for cross-section escape.
```

## 768px tablet — top navigation, non-detail route

```text
Viewport: 768px
Header: 64px
No persistent left sidebar

+---------------------------------------------------------------------------+
| AnnounceIt  Overview Widgets Content Analytics  Billing Account       [@] |
+---------------------------------------------------------------------------+
|                                                                           |
| Widgets                                                                   |
| Manage embeddable widgets                           [ + New widget ]       |
|                                                                           |
| +-----------------------------------------------------------------------+ |
| |                                                                       | |
| |                         full-width page content                       | |
| |                         about 720px after padding                      | |
| |                                                                       | |
| +-----------------------------------------------------------------------+ |
|                                                                           |
+---------------------------------------------------------------------------+

Behavior:
- All six primary destinations fit at 768px if labels remain concise.
- Active top-nav item uses primary text + 3px underline + semibold weight.
- If future items no longer fit, this approach must move to a menu or scrollable
  nav; that is a scalability weakness.
```

## 768px tablet — widget detail with contextual panel

```text
Viewport: 768px
Context panel: 208px
Gap: 20px
Detail content: remaining width after padding

+---------------------------------------------------------------------------+
| AnnounceIt  Overview Widgets Content Analytics  Billing Account       [@] |
+---------------------------------------------------------------------------+
| Widgets / Holiday Sale Banner                                             |
|                                                                           |
| +------------------+  +-------------------------------------------------+ |
| | < All widgets    |  | Holiday Sale Banner       [Publish][Design]      | |
| |                  |  | announcement  active                            | |
| | Holiday Sale Ba  |  |                                                 | |
| | -----------------|  | +---------------------------------------------+ | |
| | [#] Overview     |  | |                                             | | |
| | [ ] Content      |  | |          selected widget section            | | |
| | [ ] Design       |  | |                                             | | |
| | [ ] Analytics    |  | +---------------------------------------------+ | |
| | [ ] Sharing      |  |                                                 | |
| | [ ] Settings     |  |                                                 | |
| +------------------+  +-------------------------------------------------+ |
+---------------------------------------------------------------------------+

Behavior:
- Panel appears only for /widgets/:widgetId/*.
- It replaces the horizontal in-content tab strip at this width.
- It is sticky within the content column when the page scrolls.
```

## 1280px desktop

```text
Viewport: 1280px
Header: 64px
Context panel: 232px on detail routes only
Composition width: viewport padding 32px each side

+---------------------------------------------------------------------------+
| AnnounceIt  Overview Widgets Content Analytics  Billing Account       [@] |
+---------------------------------------------------------------------------+
| Widgets / Holiday Sale Banner                                             |
|                                                                           |
| +--------------------+  +-----------------------------------------------+ |
| | < All widgets      |  | Holiday Sale Banner    [Publish][Design][...] | |
| |                    |  | announcement  active                          | |
| | Holiday Sale Banner|  |                                               | |
| | -------------------|  | +-------------------------------------------+ | |
| | [ ] Overview       |  | |                                           | | |
| | [ ] Content        |  | |                                           | | |
| | [#] Design         |  | |        selected widget section            | | |
| | [ ] Analytics      |  | |        comfortable width                  | | |
| | [ ] Sharing        |  | |                                           | | |
| | [ ] Settings       |  | |                                           | | |
| +--------------------+  | +-------------------------------------------+ | |
|                         +-----------------------------------------------+ |
+---------------------------------------------------------------------------+

Width budget at 1280px:
- 64px total outer padding leaves 1216px.
- 232px context panel + 24px gap leaves about 960px for detail content.
- On non-detail routes, the full 1216px fluid measure is available before the
  standard content max-width constraint is applied.
```

## 1920px wide

```text
Viewport: 1920px
Header inner composition: centered, max 1440px
Content composition: centered, max 1200px
Context panel remains 232px; it does not grow

+--------------------------------------------------------------------------------+
|      AnnounceIt  Overview Widgets Content Analytics Billing Account        [@] |
+--------------------------------------------------------------------------------+
|                                                                                |
|          +--------------------+  +----------------------------------+          |
|          | < All widgets      |  | Holiday Sale Banner              |          |
|          |                    |  | [Publish][Design][Copy embed]    |          |
|          | Holiday Sale Banner|  |                                  |          |
|          | -------------------|  | +------------------------------+ |          |
|          | [ ] Overview       |  | |                              | |          |
|          | [ ] Content        |  | |     selected section         | |          |
|          | [#] Design         |  | |     centered composition     | |          |
|          | [ ] Analytics      |  | |                              | |          |
|          | [ ] Sharing        |  | +------------------------------+ |          |
|          | [ ] Settings       |  |                                  |          |
|          +--------------------+  +----------------------------------+          |
|                                                                                |
+--------------------------------------------------------------------------------+

Width math:
- Centered composition maxes at about 1200px.
- 232px panel + 24px gap leaves about 944px for detail content.
- Non-detail pages can use the full standard content measure without a permanent
  global sidebar deduction.
```

## Navigation and widget drill-in behavior

- Global navigation stays shallow and horizontal.
- The left panel appears only when the route has real depth: widget detail.
- Entering a widget detail route activates Widgets in the top navigation and reveals the contextual panel.
- `< All widgets` is the consistent exit. It is always visible at the top of the contextual panel on tablet+ and as a mobile back row on phone.
- The six widget-detail sections live in the contextual panel on tablet+ and in a horizontal scroller on phone.
- This model generalizes well if future sections also gain depth, but it introduces two navigation systems.

## Mobile behavior

- There is no sidebar or drawer for global navigation.
- Bottom nav provides direct core destinations.
- More opens a bottom sheet for secondary destinations: Analytics, Billing, Help & feedback.
- This is scalable, but it moves Billing/Analytics one tap farther away than direct top-level items.

## Help, docs, feedback, and environment affordances

- Help/feedback lives behind a top-bar help menu on tablet+.
- On phone it is inside the More sheet.
- Docs are inside Help rather than primary navigation.
- Any environment badge sits next to the wordmark in the header.

## Strengths

- Maximizes content space on non-detail routes.
- Matches the actual shallow top-level IA instead of over-weighting six links in a permanent sidebar.
- Very clear drill-in model: a left panel appears exactly when hierarchy exists.
- Wide screens feel intentionally composed rather than dominated by chrome.

## Tradeoffs

- Directly departs from the owner's requested persistent left bar.
- Horizontal navigation does not scale well beyond six or seven destinations.
- Moving navigation from top to bottom/context panel across breakpoints creates more responsive and accessibility complexity.
- Users lose persistent visibility of all global destinations on phone behind More.
- Potentially conflicts with the existing end-state spec that calls for a desktop left sidebar.

---

# 4. Comparison

Ratings are relative within these three approaches.

| Criterion | A. Fixed sidebar | B. Collapsible rail + context | C. Top nav + contextual panel |
| --- | --- | --- | --- |
| Implementation cost | Low | Medium | Medium-high |
| Mobile UX | Medium-low: drawer adds taps; weak for phone publishing | High: direct bottom nav for core loop | High-medium: bottom nav is good, More adds a tap for Analytics/Billing |
| Scalability to more nav items | Medium: vertical space scales, but fixed width is costly | High: grouping, rail, labels, and flyouts scale | Medium-low: horizontal nav saturates quickly |
| Multi-widget drill-in support | Medium-low: stable but shallow; context stays in content | High: contextual branch without a permanent second panel | High: contextual panel is explicit and spacious |
| Accessibility risk | Low-medium: drawer focus management required; otherwise simple | Medium: collapsed labels, flyouts, and responsive nav switching need care | Medium-high: moving navigation patterns and More sheet increase focus-order complexity |
| Match to owner request | High | High-medium: still clearly a left bar, but adaptive | Low-medium: challenges the premise |
| Match to existing end-state spec | Medium: fixed rather than collapsible; drawer rather than bottom nav | High | Medium-low |
| Content space on tablet | Low-medium | High | High |
| Wide-screen composure | Medium | High | High |

## Recommendation

Adopt **Approach B — collapsible rail sidebar with contextual widget drill-in** as the design direction.

### Rationale

1. It satisfies the product owner's request for a clean left bar without treating that bar as a rigid, always-full-width fixture.
2. It best matches `plans/features/ui-design-core.md`: desktop left sidebar plus top bar, collapsible sidebar with expanded default, and mobile bottom navigation.
3. It preserves the publishing-first mobile experience. A bottom nav is more appropriate than a hamburger drawer for a product whose core promise is updating a site from a phone.
4. It scales vertically for future product navigation while the rail mode preserves content space on tablets and dense desktop workflows.
5. The `Current widget` section uses hierarchy the product already has. It improves orientation and back navigation without introducing a second permanent navigation panel.
6. It avoids the larger IA departure in Approach C. Approach C is attractive spatially, but it is less aligned with the stated end-state shell and will age poorly if more top-level destinations are added.

### Recommended scope control

Implement Approach B in two layers so the shell does not become overbuilt:

1. **P0 shell:** expanded/collapsed sidebar, mobile bottom nav, grouped nav, user menu, active states, Help placement, keyboard/focus behavior.
2. **P0 or fast-follow drill-in:** `Current widget` block in the expanded desktop sidebar. If schedule pressure is high, keep the existing horizontal widget tabs everywhere first, then add the contextual sidebar block as a focused follow-up.

Do not adopt Approach C as the default shell. Reuse its best idea selectively: contextual navigation should feel purposeful and spacious, not like a duplicate permanent panel.

## Acceptance implications for the eventual implementation

- Add shared shell primitives rather than one-off dashboard-only markup where reuse is clear: Sidebar/NavItem, UserMenu/Avatar, Drawer/Sheet, Tooltip, and possibly Breadcrumbs/BackLink.
- Use semantic tokens only; no raw palette utilities or light-mode-specific shadows.
- The active route must be perceivable without color and exposed with correct `aria-current` semantics.
- Keyboard focus order, drawer focus containment, Escape behavior, focus restoration, and reduced-motion behavior are acceptance criteria, not polish.
- The same six widget-detail route segments must remain canonical regardless of whether they are rendered in a sidebar block or horizontal content navigation.
- Do not treat navigation visibility as authorization. Permission gates and server-side enforcement remain authoritative.
