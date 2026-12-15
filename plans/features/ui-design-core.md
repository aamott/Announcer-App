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

**Mobile:** top title/actions + content + bottom nav (Overview, Widgets, Content, Account; 64px plus safe-area inset, Analytics/Billing reachable via the user menu). Touch targets, cards, quick publish actions. Avoid dense tables on mobile. Full-screen focus routes such as guided setup and the Designer may suppress ordinary shell chrome when their fixed visual-viewport layout requires it.

The bare email/sign-out header controls are replaced by a compact user menu (avatar initials + email, shared `DropdownMenu`): Account, Analytics, Billing, divider, then a non-danger Sign out. Visible-on-focus skip links lead to main content everywhere and to navigation on phone, where the bottom bar is the last tab stop.

The dashboard loads Content, Analytics, Billing, and widget settings when their routes open. The shell keeps navigation available while those pages load.

## Overview page

Two mutually exclusive faces. **First-run:** while activation is incomplete the compact action-first checklist IS the page — no title chrome, no stat tiles. Four numbered steps (create widget → publish → install → verify); publishing and installing are parallel tracks once a widget exists, creation is the one serial gate, and the true zero state renders step 1 as an inline one-input creation form rather than a modal. Install/verify deep-link into guided setup (`/widgets/:id/setup`) and never duplicate its snippet-copy or verification UI; copy clicks are browser-local progress only, while verification uses `firstServedAt` as serve-path evidence rather than proof of installation/rendering on a particular page. Invite-driven signups skip this owner onboarding entirely and land on the shared widget.

**Established:** account-level attention triage ("what needs you") first — cap-restricted widgets, never-served widgets past an activation-age threshold, and drafts past a staleness threshold, ordered visitor-impact-first, capped at four visible items with overflow collapsed into a count — then recently edited content and one compact usage panel (billable views/cap for owners, informational month rollup otherwise). Billing enforcement fails open: no billing data, no cap alarm. When nothing needs attention a positive one-line all-clear renders instead of a void; there are no vanity stat cards. **Pending invitations** with accept/decline slot into the ordering once `plan:collaboration-inbox` exists; they are never fabricated from widget-local data. Everything derives from already-loaded account data — no N+1 widget fetches. Primary action is contextual (content creation when any widget is publishable; hidden otherwise).

## Content page

The Content page lists announcements, Blog posts, and FAQ entries across widgets. Callouts are edited on their own widget pages. Recently-edited is the default sort; the Edited column toggles direction. Filters are URL-synced (shareable, and the attention list deep-links `/content?status=draft`): debounced search over title/body, a widget select, and a segmented status control using the canonical scheduling groups — Live, Scheduled, Draft, Ended — never the retired "Unpublished" vocabulary. Desktop renders a real table with row-click-to-edit; phones render stacked row-cards with the same row model. Widgets cells carry health markers (verified / not embedded / ⚠ cap restricted). Per-row actions are role-aware per row (hide-never-disable, fail closed; RLS is the real guard). Explicit empty states: no widgets (create a widget first), zero content (clear creation path), and empty filter results (what matched nothing + clear filters). Creation appears only when at least one widget grants publish permission, and the picker is limited to publishable widgets. `/content?create=1&widget=<id>` is the canonical creation deep link; the widget filter doubles as the create-picker preselection when that widget is publishable. Editing stays in the shared editor sheet for now, structured around create/edit state plus `?create=1` / `?edit=<id>` deep links so a later master-detail editor can replace it. Editors keep browser-local drafts per widget/create-or-edit context so mobile interruptions do not lose content; successful saves clear drafts and explicit discard is available. Announcements are clipped only in the public output when their serialized text exceeds the limit. Blog and FAQ require the full entry to fit before saving.

## Billing page

A cost-control console, not a checkout page: account-level alert (only when loaded server state warrants one — payment failure first, then cap states) → current-period hero (accrued cost, base/PAYG breakdown, reset date, cap meter or factual no-cap state) → usage, plan decision list, and overage controls in a responsive two-column body → Stripe/best-effort footnote. Stripe is the billing source of truth; the page renders only real API data — no fabricated payment methods, invoices, or projections. Unimplemented integrations are simply absent, never dashed placeholders. Healthy state renders no banner. Billing load failure shows a neutral unavailable notice (no billing changes were made) and never cap/restricted warnings — enforcement fails open. Plan changes and cap edits confirm in `ConfirmDialog`/`Sheet` with factual consequences (never `window.confirm`); cap copy always states enforcement is best-effort, not a guarantee. PAYG controls reflect today's API; copy stays factual and presumes nothing about the launch overage model (open decision — see `billing-payg.md`).

## Analytics page

Honest fixed-range usage reporting: segmented ranges 7D / 30D / Month / All (default 30D, URL-synced as `?range=`), summary stat cards, a dependency-free CSS bar visualization binned into whole-day groups (exact totals, zero-view days included), an accessible `<details>` data-table equivalent, and a per-widget comparison (range views, share, all-time totals, links) as a desktop table and stacked rows on phones. The dashboard reads paged per-widget UTC day totals and reuses them when the range changes. Zero-view widgets render as accurate zero rows — never dropped, never interpolated. No chart library, no custom date picker, no invented precision (no fake peak days or fractional averages). The footnote states analytics is informational, may not reconcile exactly with Billing, and that Stripe is the billing source of truth.

## Account page

A narrow centered identity/security page — never collapsed into the user menu: readout-only profile (no dead display-name editing), email state with a real resend-verification action when unverified, sign-in/security holding only real affordances (password reset link, non-danger sign out), and workspace shortcuts to Billing/Analytics. No danger zone — account deletion does not exist. The Sharing section is a deliberate empty integration slot for `plan:collaboration-inbox` and renders nothing until then.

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

`packages/ui` exports the shared primitives overhaul surfaces consume; page-local copies are tech debt. Forms/actions: `Button`, `Input`, `Textarea`, `Select`, `Switch`, `FormField`, `SearchInput` (debounced, Escape clears, focus-safe clear button), `CopyButton`, `ConfirmDialog`. Feedback: `AlertBanner`, `StatusMessage`, `Badge`, `EmptyState`, `Skeleton`, `Spinner`, `UsageMeter` (`role=progressbar`, healthy/warning/danger slots). Overlay: `Dialog`, `Sheet` (bottom sheet on phones, centered dialog ≥768px; focus trap, Escape/backdrop dismissal, focus return), `DropdownMenu` (WAI-ARIA menu-button: arrows/Home/End, Escape returns focus to trigger; compose router links with `dropdownMenuItemVariants`). Data display: `Table<T>` (semantic markup, sortable header buttons with `aria-sort`, controlled two-state sort, empty/loading composition — consumers own scroll wrappers because `overflow-x` clips open menus), `FilterChips` (native same-name radio inputs with styled labels — browser owns arrow-key move-and-select and one-tab-stop grouping; never a scripted roving-tabindex radiogroup — active = subtle+border+text never color-alone), `RelativeTime` (`<time>` with ISO `datetime` + absolute `title`), `AvatarStack` (initials washes cycling subtle slots, `+N` overflow names everyone), `Tabs`, `Checklist`. The shared `Sheet` is modal and focus-trapping; the Designer’s persistent canvas-first bottom control surface is a fixed layout region, not automatically this modal primitive.

Extract only meaningful repeated product concepts, not utility-only wrappers. Local layout and spacing may stay as utilities in feature components. Design changes should update tokens/variants and refactor affected patterns rather than adding parallel local implementations.

## Permissions

UI gates mirror server rules. Client hints only; RLS + API authoritative. Widget-scoped gates fail closed while roles load or when no role exists. Account-level creation is not derived from an accidental widget role: users may create their own widget subject to tier caps, while cross-widget publish actions require a publish-capable role on at least one target widget. Surfaces hide (never disable) what a role can never use.

## Related

Widget-specific patterns: `ui-design-widgets.md` (same folder).
