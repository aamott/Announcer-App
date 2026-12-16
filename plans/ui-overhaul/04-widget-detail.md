# 04 — Widget page

Decided direction for the widget detail surface (`/widgets/:id`). This document replaces the earlier layout exploration; the exploration's wireframes are superseded and preserved only in git history.

## The decision

The widget page uses **Layout 2 ("toolbar")** — owner-approved. There are **no tabs, no hero, no badges row, no stat tiles**: the header is the widget name plus one plain-language status line, with a Share(faces)/Customize/⚙ toolbar; the page body is the grouped announcement list; a read-only preview card sits in a side column on wide screens. This supersedes the earlier "6→4 tabs" consolidation (decision point 2). Unverified widgets never see this page — they route into the guided setup focus mode instead.

Reference mockups (in `plans/ui-overhaul/mockup/`): `widget.html` (owner, live), `widget-member.html` (collaborator), `widget-restricted.html`, `widget-empty.html`, `widget-settings.html`, `widget-share.html`. Rationale and rejected alternatives are summarized at the end of this document.

## Wireframes

### ~360px (phone)

```
┌────────────────────────────────────┐
│ ← Widgets                          │
│ Holiday Sale Banner                │
│ ● Live on riverstonebakery.com     │
│   2 showing, 1 scheduled ·         │
│   1,204 views this month →         │
│                                    │
│ [👤👤👤] [🖌] [⚙]   ← icons only  │
├────────────────────────────────────┤
│ Announcements        [ + New ]     │
│                                    │
│ LIVE NOW                           │
│ ┌────────────────────────────────┐ │
│ │ Holiday hours — closed Dec 25  │ │
│ │ Live now · edited 2h ago       │ │
│ │              [Edit]        [⋮] │ │
│ └────────────────────────────────┘ │
│ ┌────────────────────────────────┐ │
│ │ Winter menu launch             │ │
│ │ Live now · edited 3d ago       │ │
│ │              [Edit]        [⋮] │ │
│ └────────────────────────────────┘ │
│ SCHEDULED                          │
│ ┌────────────────────────────────┐ │
│ │ New Year's opening times       │ │
│ │ Starts Dec 31 · draft saved    │ │
│ │              [Edit]        [⋮] │ │
│ └────────────────────────────────┘ │
│ DRAFTS (1) ····                    │
│ ▸ ENDED (14)          ← collapsed  │
└────────────────────────────────────┘
```

### ~1280px (desktop)

```
┌──────────────────────────────────────────────────────────────────────────┐
│ ← Widgets                                                                │
│ Holiday Sale Banner                  [👤👤👤 Share] [🖌 Customize] [⚙]     │
│ ● Live on riverstonebakery.com · 2 showing, 1 scheduled ·                │
│   1,204 views this month →                                               │
├──────────────────────────────────────────────────┬───────────────────────┤
│ Announcements              [ + New announcement ]│                       │
│                                                  │                       │
│ LIVE NOW                                         │                       │
│ ┌──────────────────────────────────────────────┐ │ On your site now      │
│ │ Holiday hours — closed Dec 25   ✎ Edit  [⋮]  │ │ ┌───────────────────┐ │
│ │ Live now · edited 2h ago      [End now]      │ │ │ (read-only live   │ │
│ └──────────────────────────────────────────────┘ │ │  widget preview — │ │
│ ┌──────────────────────────────────────────────┐ │ │  live content     │ │
│ │ Winter menu launch              ✎ Edit  [⋮]  │ │ │  only)            │ │
│ │ Live now · edited 3d ago      [End now]      │ │ └───────────────────┘ │
│ └──────────────────────────────────────────────┘ │ Customize →           │
│ SCHEDULED                                        │                       │
│ ┌──────────────────────────────────────────────┐ │                       │
│ │ New Year's opening times        ✎ Edit  [⋮]  │ │                       │
│ │ Starts Dec 31                 [Publish now]  │ │                       │
│ └──────────────────────────────────────────────┘ │                       │
│ DRAFTS (1)                                       │                       │
│ ▸ ENDED (14)                          collapsed  │                       │
└──────────────────────────────────────────────────┴───────────────────────┘
```

## Anatomy

- **Header, left:** widget name (H1, wraps safely for long names) plus one plain-language status line: `● Live on riverstonebakery.com · 2 showing, 1 scheduled · 1,204 views this month`. The domain links to the site; the views link goes to the account Analytics page filtered to this widget.
- **Header toolbar, in frequency order:**
  1. **Share** — button with an avatar stack (who has access, visible without a click). Opens the Share dialog (see `08-sharing.md`).
  2. **Customize** (brush icon) — opens the full-screen designer route `/widgets/:id/design` with the page-context canvas as default preview.
  3. **⚙ gear** — opens the Settings page `/widgets/:id/settings`.
- On phones (<640px) the Share/Customize labels collapse to icons; the faces stay.
- **Body:** "Announcements" heading + **New announcement** primary button ("New" on phones). List grouped **Live now / Scheduled / Drafts / Ended**, Ended collapsed. Each row: Edit, one contextual verb (End now / Publish now / Publish / Republish, hidden <640px), and a kebab.
- **Side column ≥1024px:** "On your site now" preview card — live content only, read-only, links to Customize. Its top aligns with the announcement body below the section heading, not with the heading row. Below 1024px it is dropped or collapsed.

## Capability map (old tab/section → new home)

| Old location | Capability | New home |
| --- | --- | --- |
| Overview tab | Live/embed status, serving facts | Header status line |
| Overview tab | View counts, mini chart | Status line views link → account Analytics filtered to this widget |
| Overview tab | "On your site" embed preview | Side-column preview card |
| Overview tab | Setup checklist / embed snippet hero (unverified) | Guided setup mode `/widgets/:id/setup` |
| Content tab | List, create, edit, delete, schedule announcements | The page body — grouped list |
| Design tab | Theme summary + Customize launch button | Customize toolbar button → designer route |
| Design tab / designer Basics | Name, restrictedMessage | Settings page → General |
| Design tab / designer Basics | maxItems / item count | Designer item-count controls (legacy values migrate); Settings read-only summary/deep link |
| Settings tab | Rename, restricted-state copy, allowed websites | Settings page → General |
| Settings tab | Embed code copy, verification facts, install guidance | Settings page → Install (incl. "restart guided setup", email instructions to a developer) |
| Settings tab | Unpublish, archive, transfer ownership, delete | Settings page → Lifecycle/Danger |
| Sharing tab | People list, invite, role changes, remove | Share dialog from the toolbar (NOT Settings) |
| Analytics tab | Per-widget views (3 numbers) | Account Analytics filtered to this widget, via the status-line link |
| Header (old) | Publish / Copy embed / Design buttons | New announcement button (body); embed copy in Settings → Install; Customize in toolbar |

Nothing is deleted in spirit: every old capability has exactly one home, and permanent redirects preserve old URLs.

## Role behavior (hide, never disable)

| Element | Owner | Editor ("Can edit widget") | Announcement manager | Viewer |
| --- | --- | --- | --- | --- |
| Status line + preview card | ✓ | ✓ | ✓ (preview reads "Preview only — {owner} controls the design") | ✓ (same note) |
| Announcement list | full CRUD | full CRUD | full CRUD | read-only; no New/Edit/verbs |
| Share button | opens full Share dialog | read-only faces chip | read-only "3 people" faces chip | read-only faces chip |
| Customize | ✓ | ✓ | hidden | hidden |
| ⚙ Settings | everything | General + Install only; no Lifecycle/Danger | hidden | hidden |
| Access context | — | — | line under status: "Maya Rivera's widget · you can manage announcements" | same, "you can view only" |

Deep links to surfaces a role can't use render the read-only or explanatory variant — never a 404 for a valid widget URL. Client gating is advisory UX; RLS + the API worker remain the enforcement.

## States

- **Setup routing:** if `firstServedAt == null`, `/widgets/:id` routes into the guided setup focus mode `/widgets/:id/setup` — no app sidebar, minimal top bar (✕ Exit setup · widget name · Step n of 3), platform picker first ("Where is your website built?"), tailored numbered steps with the embed code at the exact paste step, an "I have a developer → email instructions" path, a passive listener ("Waiting for your widget to appear… we'll notice automatically" + "Open my site"), a shame-free stale-escalation variant after a few minutes, and a success moment ("It's live! We saw it on … 12 seconds ago") with one next action. Exiting midway returns to the Widgets list; re-entering an unverified widget resumes setup.
- **Restricted** (spending cap reached): the status line becomes the warning — `⚠ Paused on riverstonebakery.com: monthly spending cap reached · Review cap` — linking to Billing. Everything else unchanged. Per architecture, enforcement fails open: no billing data, no warning.
- **Empty** (live, no announcements): empty state in the list body with a single New announcement action.
- **Loading:** fixed-geometry skeleton of header + list (no layout shift); toolbar ghosts.
- **Error:** network failure keeps the shell and offers inline retry; a definitive miss (deleted/no access) renders the "widget unavailable" empty state — never alarm copy for a transient failure.

## Routes

| Route                   | Purpose                                                   |
| ----------------------- | --------------------------------------------------------- |
| `/widgets/:id`          | the widget page (or redirects into setup when unverified) |
| `/widgets/:id/setup`    | guided setup focus mode                                   |
| `/widgets/:id/design`   | full-screen designer route                                |
| `/widgets/:id/settings` | settings page: General / Install / Lifecycle-Danger       |
| `/invite/:token`        | invitation review page (see `08-sharing.md`)              |

Permanent redirects from the old tab URLs: `overview|content|analytics` → `/widgets/:id`; `design` → `/widgets/:id/design`; `sharing` → `/widgets/:id?share=1` (opens the Share dialog); `settings` → `/widgets/:id/settings`. Keep forever — old links live in emails and docs.

## Rejected alternatives

| Alternative | Why rejected |
| --- | --- |
| Gear-only menu (Layout 1) | Calmest header, but hides sharing behind a generic icon — sharing matters too much for two clicks. |
| Two tabs + gear (Layout 3) | Familiar runner-up; keeps a tab bar the page no longer needs and still hides people behind the gear. |
| One long page (Layout 4) | Easy to scan but long, and awkward to degrade by role — would need a read-only variant of every section. |
| Rail + pane (Approach B in exploration) | Doubles vertical navigation against the sidebar shell; scaling to many sections is speculative generality. |
| Canvas-as-page (concept A wholesale) | The site-context canvas is right for the designer, wrong as the management page — it demotes the daily posting job. |
| Always-open composer feed (concept B wholesale) | A persistent composer boxes the list into a feed metaphor; posting is frequent but not continuous — one primary button suffices. |

**Borrowed from:** concept B's grouping (Live now / Scheduled / Drafts / Ended) and the "Publish now" verb; concept A's canvas for the designer preview; concept C's setup focus mode.

## Mockups

Files in `plans/ui-overhaul/mockup/` (created in parallel — plain names, not links):

- `widget.html` — the live page (owner)
- `widget-member.html` — announcement-manager view
- `widget-restricted.html` — restricted-at-cap state
- `widget-empty.html` — live, no announcements
- `widget-settings.html` — the settings page
- `widget-share.html` — the Share dialog
- `widget-setup.html` — guided setup, platform picker + steps
- `widget-setup-stale.html` — stale-escalation variant
- `widget-setup-done.html` — "It's live" success moment
- `designer-desktop.html` — the designer route with page-context canvas

## Announcement editor (decided)

New/Edit open a `Sheet` (bottom sheet on phones, centered dialog on desktop), never inline expansion or a dedicated route. Fixed-position action row keeps Save reachable over the phone keyboard; one modal grammar shared with the Share dialog and filter sheet. Mockup: `mockup/editor-sheet.html`; scheduling fields imply a start/end timestamp model extension owned by the widget-page story.
