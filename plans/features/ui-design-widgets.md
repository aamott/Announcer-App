# UI Design — Widgets (End State)

Core philosophy and shell: `ui-design-core.md` (same folder). This spec describes the target end state; current implemented behavior may lag it — stories in flight close the gap.

## Widgets Home

Responsive hybrid: a real table at ≥768px (Name/Status/Embed/Views/Updated, sortable, paginated at 25), purpose-built stacked row-cards below 768px. Never table-only on phones; never cards-only on desktop. One shared row model powers both layouts — no forked filtering/sorting logic. Search + status/embed/ownership filters up top, URL-synced in `q`/`status`/`embed`/`ownership`/`sort`/`dir`/`page` (defaults omitted, back/forward preserved), with active-filter pills and a clear-all affordance. Ownership filters use the signed-in account and widget owner ID, with no additional request. Mobile search stays visible; other filters live in an instant-apply bottom `Sheet`. Result counts and empty-results recovery ("Clear search and filters") stay accurate. Bulk actions deferred.

**Row click:** desktop — the Name link only (rows are not clickable surfaces); mobile — the whole card surface is a single link, with the kebab as the only nested control. Kebab: New announcement uses the canonical `/content?create=1&widget=<id>` creation deep link, then canonical navigation actions (Finish setup first when applicable, then Customize, Settings, Share) plus secondary/destructive actions (copy embed, clone, archive/restore, delete with confirm), hidden when not role-allowed — never merely disabled.

**Row shows:** name, lifecycle badge, embed status, monthly views, updated, permission-aware actions. Names wrap 2+ lines before truncate. Embed status is factual (`firstServedAt` null = no verified browser-embed serve; timestamp = first active payload served to a browser-originated embed request), not a static “ready” label or proof of installation/rendering on a desired host page — positive wording is `✓ Verified`. Views are a second-pass read of the UTC daily usage totals for the current month that never blocks the base table; cells render `–` until the rollup arrives and `0` for a loaded-but-empty month. Setup-incomplete widgets (`firstServedAt == null && status == 'active'`) are pinned first under every sort, tinted with a warning accent, and carry a Finish setup cue; on mobile cards that cue displaces the stats line.

**Shared widgets** appear in the same table as owned ones — no separate hub — with a plain-language owner/access subline ("Maya Rivera's widget · you can manage announcements").

## Widget page (end state — no tabs)

`/widgets/:id` is a single page, not a tabbed layout:

- **Header, left:** widget name (H1) + one plain-language status line: `● Live on riverstonebakery.com · 2 showing, 1 scheduled · 1,204 views this month` (domain links to the site — until allowed-websites data ships, the line carries the lifecycle/serve facts only; views are a month-scoped rollup).
- **Header toolbar, frequency order:** **Share** (with avatar stack — who has access is visible without a click; opens the Share dialog), **Customize** (opens the designer route), **⚙** (opens the Settings page). Labels collapse to icons on phones; the faces stay.
- **Body:** the announcement list, grouped **Live now / Scheduled / Drafts / Ended** (Ended collapsed), with a New announcement primary action. Rows: Edit, one contextual verb (End now / Publish now / Publish / Republish), kebab.

**Announcement editor:** a `Sheet` — bottom-anchored on phones, centered dialog on desktop — shared by New and Edit. Fields: Title, Message, When-should-it-show (Live now / Schedule / Draft), Ends (manual / automatic date). Save/Cancel/Delete row is fixed-position inside the sheet so actions stay reachable when the phone keyboard is open. Scheduling uses the `startsAt`/`endsAt` half-open window on top of the `published` intent flag — the same serving rule the runtime applies. When editing copy, unchanged scheduling controls preserve the exact saved timestamps, including an immediate end. Rejected containers: inline row expansion (Save stranded off-screen once the phone keyboard opens; needs one-open-at-a-time rules) and a dedicated route (navigation too heavy for a two-field form; browser-back is the worst cancel path).

- **Side column ≥1024px:** read-only "On your site now" preview card (live content or the active restricted state), linking to the designer. Its top aligns with the announcement body below the section heading, not with the heading row.
- **No hero, no badges row, no stat tiles.** Analytics is not a page section — the status-line views link carries it. House style is low-chrome and action-first.

**Roles degrade by hiding, never disabling:** editors keep Customize + limited Settings; announcement managers lose Customize/gear and get a read-only faces chip plus an access line under the status line; viewers get a read-only list. Deep links to hidden surfaces render read-only/explanatory variants, never 404s.

**Restricted state** (included-view allowance or spending cap reached): the status line becomes the warning, linking to Billing and naming the active boundary. Enforcement is best-effort and fails open — no billing data, no warning.

## Guided setup mode

Announcement creation opens `/widgets/:id/setup`, a focus mode with no app sidebar and a minimal top bar (exit · widget name · step n of 3). Setup is skippable: a **Skip for now** link exits to `/widgets/:id` at any time, and `/widgets/:id` stays reachable for unverified widgets (`firstServedAt == null`), where owners see a non-blocking setup banner linking back into `/widgets/:id/setup`. Platform picker first ("Where is your website built?"), then tailored numbered install steps with the embed code at the exact paste step, an "email instructions to a developer" mailto path, passive automatic verification detection, a shame-free stale-escalation state, and a single-next-action success moment. Exiting midway returns to the widgets list; re-entering resumes. Guided setup is owner/editor (`widget.config.edit`) territory — other collaborators deep-linking there land on the widget page. A widget that verifies during setup shows the success moment once in place; direct setup links for already verified widgets redirect to the management page, except Settings' "Restart guided setup" which reopens the install flow via `?restart=1`. Setup-incomplete pinning/cues on the widgets list apply to owned widgets only. Verification uses `firstServedAt` as serve-path evidence, honestly framed — never as proof of installation in a particular location or client-side rendering. Overlapping foreground, interval, and manual verification checks share the in-flight widget read. Guided setup is the single owner of snippet copy, paste steps, and verification UI: the Overview's first-run checklist deep-links here for install/verify rather than duplicating them, and copying the snippet inside setup is what advances the checklist's browser-local install progress (never install evidence).

## Settings page

`/widgets/:id/settings`, sectioned: **General** (name, restricted-state message, owner-editable approved websites, and a read-only item-count summary/deep link), **Install** (embed code copy, factual verification state, restart guided setup, email instructions to a developer as a `mailto:` handoff — there is no server email endpoint), a **People** signpost to Share (never people controls), **Lifecycle/Danger** (unpublish/publish, archive/restore, transfer ownership as a dedicated confirmed dialog with an active-member target, delete). Non-owner editors see General + Install only; lifecycle/danger is owner-only and hidden otherwise; viewers and announcement managers deep-linking here get read-only fields, never a 404.

The Designer owns item count through **include up to** and **visible at once** because count is inseparable from layout. Legacy `maxItems` migrates into “include up to”; backend validation still treats missing/null/invalid legacy values as 15, floors fractions, and caps oversized include-up-to values at 25 as a payload/abuse guardrail. “Visible at once” is type- and layout-aware, initializes from the type/layout default, is clamped so it does not exceed include-up-to, and is user-tunable only for variable-count layouts (fixed one-at-a-time layouts always resolve to one). Count normalization accepts positive finite numeric input, floors fractional counts, ignores missing/null/non-positive/non-finite values, and caps the result. Neither control removes entries from content management.

## Routes and redirects

`/widgets/:id` (page), `/widgets/:id/setup`, `/widgets/:id/design` (designer), `/widgets/:id/settings`. The old tab URLs redirect permanently: `overview|content|analytics` → `/widgets/:id`, `sharing` → `/widgets/:id?share=1` (opens the Share dialog), `settings` → `/widgets/:id/settings`; `design` is already the canonical designer URL. `/invite/:token` is the invitation review page.

## Sharing (summary)

Sharing is per-widget, by named email invitation to a specific person — never open "anyone with the link" access. Roles are presented in plain capability language with exclusions ("Can manage announcements" — the default invite role, "Can edit widget", "Can view only", "Widget owner"); UI copy says "Sharing"/"Share", not "Collaborators". The implemented owner surface is the **Share dialog** from the widget toolbar and `/widgets/:id?share=1`: owner first, then active members and pending invitations together, with role changes, removal, seat usage, and the invite form. Ownership transfer is a dedicated confirmed flow in Settings, never the dialog. **Current invitation limitation:** the API can invite only an email that already has an AnnounceIt account; the dialog states that and shows the server's 404 when none is found. Resend, cancel/revoke, copy-link, expiry countdowns, and email/token invitations for people without accounts are deliberately absent until `plan:collaboration-invitation-flow`. The target collaborator surfaces remain: shared widgets in the normal table, Account-page invitation/membership management, `/invite/:token` accept/decline, Overview attention items, and invite-driven signup landing on the shared widget.

## Lifecycle and deletion

Owner-only controls publish/restore to active, unpublish to draft, archive, restore, and delete. Archived widgets are owner-restorable; delete is a confirmed soft-delete tombstone hidden from customer lists. Delete copy must state exactly what happens: embeds stop rendering, content/usage/billing history is preserved, and restoration requires support. Non-owners never see lifecycle or delete controls.

## Creation

Choose the widget type and give it a name. Appearance is deferred to the designer. Announcement creation opens guided embed setup. Callout, Blog, and FAQ open their widget page to add content before installing the embed.

## Callout

Create a Callout from the widget type picker. Its widget page edits a heading, message, and optional labeled HTTP or HTTPS link, with a preview of unsaved changes. Start embed setup from the same page. Owners, widget editors, and content editors can publish changes. Viewers see the saved preview. Callouts have one content block, so they are managed on the widget page and are excluded from announcement destinations in Content.

## Blog and FAQ

Blog publishes plain-text posts and FAQ publishes questions with plain-text answers. Visitors can expand and collapse an entry with a keyboard or pointer to see its full text in the embed. Both preserve line breaks and share the publication controls, schedule, content roles, and published-entry limits. The editor can preview unsaved text and blocks saving when it exceeds the public text limit. Both types appear in Content and use the same embed setup and designer as other widgets. These pilots do not provide standalone post URLs, rich text, images, or uploads.

## Widget Designer

A dedicated full-screen **route** (`/widgets/:id/design`) opens from the widget page's Customize action. It has a Design/Code switch, device previews, a shared local draft, explicit Save/Discard, and unsaved-change guards. Design starts on Theme and uses **Theme, Layout, Colors, Text, and Spacing** buttons beside the preview. Layout groups type-aware presets, item counts, and available browsing options. Browsing uses arrows and dots for one-at-a-time, horizontal swipe/scroll for card rows, and disclosures for Blog/FAQ. Auto-rotate stays advanced and off by default, pauses on hover/focus, and respects reduced motion. Inline placement follows where the embed is installed. **Announcement strip** is an Announcement preset that selects **One at a time**. **Sidebar card** uses compact spacing. **Match site** inherits the page's font and text color on a transparent surface. Theme changes preserve authored CSS and token overrides. The simulated page shows how inherited text changes with the background. Runtime-controlled shell placement is planned separately.

Design and Code share one simulated site and device frame. The kebab beside Save offers Desktop, Tablet, and Mobile widths, light, dark, checkerboard, and custom backgrounds, plus Reload preview. These controls are available in read-only mode. Background preferences are stored per user in the browser. Fixed-width device frames scroll horizontally. The shared renderer previews saved Callout content or eligible published feed entries using the Designer draft’s include-up-to and visible-at-once values. The preview displays loading, error, and empty states.

The Designer owns layout-facing appearance and item count; Settings retains name, domains, lifecycle, and restricted-state copy plus a read-only count summary/deep link. Each surface sends only its edited fields, and the shared optimistic save reapplies them to the latest config on conflict. The Designer accepts one save at a time and keeps later edits in the draft when a save returns. Concurrent edits to other fields and unrecognized config keys survive. Progressive disclosure keeps the simple path light, with custom CSS as the explicit power path. Monaco is bundled/self-hosted and lazy-loaded only for Code mode. Invalid CSS is a non-blocking status, with a preview-without-custom-CSS bisect control. The simple path must work fully on phones; Code mode stays available everywhere but is desktop-optimized. Roles without `widget.design.edit` keep a working deep link with preview controls and read-only explanatory chrome, never a 404.

Design reports when custom CSS can override visual settings and offers **Edit CSS** to open **Overrides** directly. Switching views retains the chosen design panel and the shared draft. Visual token edits update the managed block in place and preserve the authored CSS around it. Editing a managed token in Code updates its visual control. The Designer menu offers **Preview without custom CSS**, and Design shows when that comparison is active.

Code mode opens on **Current styles** with resolved theme tokens, built-in layout rules, and sanitized custom CSS in cascade order. **Edit override** jumps to the existing override or inserts it once. In **Overrides**, a native design-token picker shows what the selected token controls and its resolved theme value. **Insert** adds its CSS variable reference at the cursor. The CSS toolbar's help button explains both views and starts **Inspect preview**. Tap a rendered part or choose it in the help panel to see its selector and design tokens. **Edit CSS** for that part opens its override. Monaco highlights syntax errors and links to the affected line and column.

The Designer menu downloads a self-contained local preview with sample content. Open it locally, edit CSS, and download the change file. Importing the latest selected file loads an unsaved draft. Import checks the widget, saved design, and renderer version. Download a fresh snapshot if an old change file targets a prior version. Saving a reviewed import uses a single compare-and-swap against the reviewed configuration. Users see when Save updates a live widget.

On phones, the preview and controls split the screen when the keyboard is closed. When it opens, the shared preview loses simulated page chrome and compresses to a live strip at the selected width. A 5px divider separates it from the controls or Monaco, which fill the remaining visual viewport beneath the skinny header. The kebab scrolls within the reduced height, and the active Design input is kept in view. Mobile uses a compact current-mode pill (`● Design` / `Code ●`) with an accessible name that states both current mode and destination. Save stays explicit; Discard and secondary actions move into the `⋮` overflow when width is constrained. The designer root must respond to visual-viewport resizing, and keyboard close preserves focus, selection, dirty state, preview position, route, and mode.

## Publish label by type

Feed lists use `Publish` as the action for a draft. The editor labels its content by type (announcement, post, or question).

Local editor drafts are scoped to the signed-in account and edit target or create destination. Older drafts without an account scope are ineligible for automatic restore. Reopening an edit draft after the entry changed requires reviewing the draft before saving it against the latest version.

## Long names

Expected (projects, clients, environments). All surfaces: safe wrap/truncate, accessible full name, actions remain reachable.
