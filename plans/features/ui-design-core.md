# UI Design — Core (End State)

End-state UI architecture for the full multi-widget platform. Active phases implement only their subset while preserving these structures. Where current implementation differs, this spec is the target — not a description of what is shipped today.

## Philosophy

AnnounceIt optimizes for **publishing content**, not configuring widgets. Content is the product; widgets are publishing destinations. Users may have multiple widgets, same-type widgets, and multiple widget types over time. The house style is **low-chrome and action-first**: no marketing heroes, no repeated affordances, no stat tiles as heroes.

## Phase delivery

Phase 1 establishes shared nav, routes, shells, and data flows. Public launch at Phase 3 when all widget types ship. Defer features by hiding them — don't rewrite IA.

## Navigation (end state)

**Desktop:** Overview, Widgets, Content, Analytics, Billing, Account

**Mobile:** Overview, Widgets, Content, Account (Analytics + Billing under Account)

User-facing label `Overview` (not Home) for account health, usage, recent widgets.

## Application shell

**Desktop:** collapsible rail sidebar (264px expanded by default, collapsing to a 76px icon rail; preference persisted per browser) + top bar (wayfinding, utilities, account menu) + content area. Tablet (768-1023px) always uses the rail posture; the collapse control is desktop-only. Navigation groups into MAIN (Overview, Widgets, Content, Analytics) and WORKSPACE (Billing, Account); the rail collapses grouping to a hairline divider. Active routes use a surface tint, a 3px primary leading indicator, stronger weight, and `aria-current` — never color alone; rail labels are visually hidden but always present for assistive technology. The sidebar "current widget" drill-in section is **not planned** — the widget page carries its own context (see `ui-design-widgets.md`).

**Mobile:** top title/actions + content + bottom nav (Overview, Widgets, Content, Account; 64px plus safe-area inset, Analytics/Billing reachable via the user menu). Touch targets, cards, quick publish actions. Avoid dense tables on mobile.

The bare email/sign-out header controls are replaced by a compact user menu (avatar initials + email, shared `DropdownMenu`): Account, Analytics, Billing, divider, then a non-danger Sign out. Visible-on-focus skip links lead to main content everywhere and to navigation on phone, where the bottom bar is the last tab stop.

## Overview page (end state)

Account-level attention triage ("what needs you") first — including cap-restricted widgets, never-served widgets, drafts, billing issues, and **pending invitations** with accept/decline — then recent content and compact usage. First-run is the compact action-first checklist header guiding create widget → publish → install/verify embed; copy/install clicks are local progress only, while verification uses `firstServedAt` as serve-path evidence rather than proof of installation/rendering on a particular page. Invite-driven signups skip this owner onboarding entirely and land on the shared widget. Primary action is contextual (`+ New Widget` before the first widget, then content creation when publishable). Single compact summary API — no N+1 widget fetches.

## Content page (end state)

Cross-widget content hub. Filters expand in later phases (draft, scheduled, type). Phase 1: announcements only via same shell. Create actions appear only when at least one widget grants publish permission; the widget picker and row actions use the role for each target widget. Editors keep browser-local drafts per widget/create-or-edit context so mobile interruptions do not lose content; successful saves clear drafts and explicit discard is available.

## Sharing model (summary)

Sharing is per-widget, two-sided, and uses "Sharing"/"Share" terminology everywhere in UI copy. Owners invite specific people by email with plain-language capability roles; there are no open link-access modes. Owner management lives in the widget's Share dialog; collaborator-facing surfaces are the widgets table (shared rows badged with owner/access), the Account page's Sharing section (pending invitations, memberships, Leave), the Overview attention list (pending invitations), and the `/invite/:token` review page with explicit accept/decline. Full widget-surface detail: `ui-design-widgets.md` (same folder).

## Styling implementation

Styling uses controlled Tailwind utilities. `packages/ui` owns runtime design tokens, the shared Tailwind entry with preflight, semantic theme bridge, reusable primitives, `cn`, and variant patterns. Application UI does not use CSS modules or component-owned handwritten CSS; the shared foundation in `packages/ui/src/styles/` is the only ordinary stylesheet layer.

Default palette utilities are disabled in favor of semantic colors; arbitrary values and important modifiers are lint errors. Rare custom utilities are centralized for browser pseudo-elements, keyframes, or similarly exceptional styling edges.

### Color and elevation tokens

Runtime tokens live in `packages/ui/src/styles/tokens.css`; `tailwind-theme.css` bridges them to utilities. Each semantic color (`primary`, `danger`, `warning`, `success`, `info`) has exactly five slots:

| Token | Utility | Meaning |
| --- | --- | --- |
| `--ai-color-{c}` | `bg-{c}` | Solid fill for badges/buttons. Pair only with `{c}-contrast` text. |
| `--ai-color-{c}-contrast` | `text-{c}-contrast` | Text/icons on the solid fill. |
| `--ai-color-{c}-subtle` | `bg-{c}-subtle` | Tinted background: badges, banners, avatar washes, active nav, row highlight. |
| `--ai-color-{c}-text` | `text-{c}` | Readable shade for text/icons on canvas, surface, and `{c}-subtle`. |
| `--ai-color-{c}-border` | `border-{c}` | Mid-strength border for tinted cards/banners/attention states. |

Neutrals add `--ai-color-surface-hover` (row/menu hover). The primary button uses explicit `--ai-color-primary-hover`/`-active` tokens — never opacity improvisation. Focus rings use `--ai-color-focus` (`outline-focus`). Elevation is `--ai-shadow-1` (`shadow-card`, cards) and `--ai-shadow-2` (`shadow-raised`, dialogs/menus/popovers).

Pairing rules: solid+contrast for filled elements; subtle+text for tinted badges/banners; subtle+border(+text) for tinted cards and attention banners. Never use a solid fill as a text color, never put neutral muted text on a tinted subtle background, and never approximate tints with opacity modifiers (`bg-primary/10`).

WCAG AA 4.5:1 is enforced for every pairing in both modes by `npm run check:contrast` (part of `npm run verify`); the script parses `tokens.css` and fails on violations or on drift between the two dark-mode triggers. Dark mode applies via `prefers-color-scheme` and equivalently via a `.dark` class on `html` or any scoped container — the toggle mechanism is unblocked even though no toggle UI exists yet. Solid and text shades diverge where one value cannot serve both roles: light-mode warning keeps its bright amber fill (dark contrast text) while its text shade is a darker burnt orange, and dark-mode text shades lighten so they stay readable on dark canvas and subtle tints.

The bridge keeps `--color-{c}` mapped to the solid so non-background utilities (`ring-{c}`, `outline-{c}`, `fill-{c}`) keep their fill meaning; `text-{c}`/`border-{c}` are custom utilities that resolve to the text/border slots. Because `border-{c}` is the mid-strength slot, emphasis/selection indicators (active-tab underlines, selected-card outlines) use `border-{c}-solid` — a bridge alias of the same solid slot, not an extra token. The token gallery at `plans/ui-overhaul/mockup/theme.html` demonstrates every slot and pairing.

### Primitive inventory

`packages/ui` exports the shared primitives overhaul surfaces consume; page-local copies are tech debt. Forms/actions: `Button`, `Input`, `Textarea`, `Select`, `Switch`, `FormField`, `SearchInput` (debounced, Escape clears, focus-safe clear button), `CopyButton`, `ConfirmDialog`. Feedback: `AlertBanner`, `StatusMessage`, `Badge`, `EmptyState`, `Skeleton`, `Spinner`, `UsageMeter` (`role=progressbar`, healthy/warning/danger slots). Overlay: `Dialog`, `Sheet` (bottom sheet on phones, centered dialog ≥768px; focus trap, Escape/backdrop dismissal, focus return), `DropdownMenu` (WAI-ARIA menu-button: arrows/Home/End, Escape returns focus to trigger; compose router links with `dropdownMenuItemVariants`). Data display: `Table<T>` (semantic markup, sortable header buttons with `aria-sort`, controlled two-state sort, empty/loading composition — consumers own scroll wrappers because `overflow-x` clips open menus), `FilterChips` (radiogroup + roving tabindex, arrows move focus and selection, active = subtle+border+text never color-alone), `RelativeTime` (`<time>` with ISO `datetime` + absolute `title`), `AvatarStack` (initials washes cycling subtle slots, `+N` overflow names everyone), `Tabs`, `Checklist`.

Extract only meaningful repeated product concepts, not utility-only wrappers. Local layout and spacing may stay as utilities in feature components. Design changes should update tokens/variants and refactor affected patterns rather than adding parallel local implementations.

## Permissions

UI gates mirror server rules. Client hints only; RLS + API authoritative. Widget-scoped gates fail closed while roles load or when no role exists. Account-level creation is not derived from an accidental widget role: users may create their own widget subject to tier caps, while cross-widget publish actions require a publish-capable role on at least one target widget. Surfaces hide (never disable) what a role can never use.

## Related

Widget-specific patterns: `ui-design-widgets.md` (same folder).
