# 07 — Auth Pages & Onboarding: Layout Explorations

> ## Decided direction (owner-approved)
>
> - The **guided setup focus mode** (`/widgets/:id/setup` — concept C's focus mode, platform-first) replaces the widget-page checklist AND the separate install/verify pages for unverified widgets. Full spec in `04-widget-detail.md`. This means this doc's rejection of Approach C is partially superseded: C's focus mode won for the per-widget setup job, though its best ideas (waiting-room copy, completion beat, skip-tolerant ordering) were always meant to be portable.
> - The **first-run overview keeps the compact action-first checklist** — the owner explicitly liked it. The overview pipeline work below still applies to that surface.
> - **Invite-driven signups skip the owner first-run onboarding** entirely and land on the shared widget (see `08-sharing.md`).
> - Auth direction is unchanged: refined minimal cards + the states matrix.
>
> Superseded below: the install/verify pages as standalone destinations, and any checklist-as-widget-page design. Still binding: the auth states matrix, the five non-negotiables, the verification feedback-loop design (§2.6), and platform-specific install guidance (§2.8) — these moved INTO the guided setup mode rather than being dropped.

---

ASCII wireframe explorations for the auth surfaces (`/signin`, `/signup`, `/reset-password`, `/update-password`, `/verify-email`) and the first-run activation journey (widget creation, embed install, serve verification). No HTML/CSS/JS here — layout direction only.

**Viewport legend:** frames drawn at 360px / 768px / 1280px / 1920px content widths. `[...]` = interactive control, `░` = app shell sidebar (owned by doc 01), `▣` = card.

**The metric this document optimizes: time-to-first-verified-embed (TTFVE).** Every choice below is justified against it. Secondary metrics: sign-up completion rate, checklist abandonment rate, support tickets about "is it working?".

---

# PART 0 — What exists today (ground truth)

## Auth inventory

All five auth screens share `AuthLayout`: a centered `max-w-md` card on `bg-surface`, brand wordmark, heading, optional subtitle, form body, footer cross-links. Already present and correct:

- `type="email"` + `autoComplete="email"` / `current-password` / `new-password` / `name`
- Turnstile slot between last field and submit, with `min-h-16` reserved space, dev bypass that never blocks, and a labelled `role="group"` wrapper
- Generic success copy on reset-request (no account enumeration)
- Full-width submit buttons, busy labels ("Signing in…")

Actual gaps (small, but they are the polish delta):

1. Errors render as a top banner only — no field-level association, no focus management toward the error, and both client validation errors and server errors look identical.
2. `noValidate` on forms means client validation is hand-rolled for password only; empty email/password submits hit the server and round-trip an avoidable error.
3. Turnstile failure has no visible state — `onError` is not wired in any auth page, so a failed challenge load silently leaves the user submitting without a token.
4. No `autoCapitalize="none"` / `spellCheck={false}` on email inputs; no `enterkeyhint` hints. Mobile keyboard is correct-by-type but not tuned.
5. `VerifyEmailPage` requires a manual "I've verified" tap — no auto-detection when the user returns to the tab after clicking the email link.
6. The card is visually bare: brand wordmark is plain text, no identity, no pitch line. Fine for P3, but the sign-up page is the top of the funnel and a single line of product promise costs nothing.

## Onboarding inventory

Current activation journey, as actually implemented:

```
SignUpPage ──► /widgets ──► CreateWidgetWizard (Dialog, 4 steps)
                               1. Choose type   ← 1 option exists, preselected
                               2. Name          ← the ONLY real input
                               3. Appearance    ← static info banner, no input
                               4. Embed         ← snippet + guide + verification
                            └── "Next steps" links out to /content?create=1
                                and /overview
OverviewPage ──► OnboardingChecklist (5 steps, hides when complete)
                 create-widget → publish-announcement → copy-embed
                 → install-embed → verify-embed
                 - copy/install are browser-local self-reported clicks
                 - verify is factual: Widget.firstServedAt
                 - manual "Check again" button = full page data refresh
Widget OverviewTab ──► EmbedVerificationStatus (per-widget, factual)
```

Structural problems, in order of TTFVE damage:

1. **The wizard is 4 steps of ceremony for 1 input.** Step 1 has exactly one option (preselected). Step 3 is an info banner. The user taps Next → type a name → Next → Create. Three taps and two screen transitions to collect one string. This is the clearest friction cut available.
2. **The journey is fragmented across 4 surfaces.** Wizard dialog (embed step) → content page (publish) → overview (checklist) → widget detail (verification). Each handoff is a drop-off point, and the wizard's "Next steps" links _close the dialog containing the embed code_ — the thing the user most needs.
3. **The checklist order fights the user's mental model.** It demands publish _before_ copy/install/verify. But publishing is independent of installing — a user whose site-builder tab is already open should be able to install first. The single-current-step derivation (`deriveOnboardingProgress` blocks all later steps) makes parallel progress impossible even though the underlying facts are unordered.
4. **Verification feedback is manual and flat.** One "Check again" button that refetches everything. No auto-check when the user returns from their site tab (the single most likely moment verification has just flipped). No elapsed-time context ("created 3 days ago, still not detected"). No debugging help — the failure banner tells you what didn't happen, not what to do about it.
5. **Copy/install steps are self-reported local clicks**, honestly labelled but occupying two of five checklist slots. They measure the user's clipboard, not their progress. They exist because verification can lag, but they crowd the funnel's spine.
6. **Install guidance is a static bulleted list.** WordPress/Webflow/Squarespace/ HTML get one line each, same visual weight, no depth. "Add a Custom HTML block" is exactly where a non-technical bakery owner gets stuck.

## Data actually available (no new backend assumed)

| Data | Source | Notes |
| --- | --- | --- |
| `Widget.firstServedAt` | widget row | the ONLY factual verification signal; monotonic once set |
| widgets, announcements | `useWidgets` / content queries | checklist derivation inputs |
| copied/installed widget ids | localStorage (`useEmbedProgress`) | device-local, self-reported |
| `deriveOnboardingProgress` | pure function | single-current-step model; can be re-derived |
| per-widget lifecycle status | `Widget.status` | draft widgets are never served — verification-blocking! |

Note the last row: a `draft` widget can never verify. Any verification UI must either force creation into `active` (current behavior — new widgets default to active) or surface status as a debugging cause.

## Coordination contract with sibling docs

- **Doc 01 (app shell):** onboarding must not depend on shell chrome beyond a route. The checklist lives in page content, not the sidebar. A shell-level "setup incomplete" indicator is _possible_ but optional — flagged for doc 01, not required.
- **Doc 02 (widgets page):** table rows surface per-widget setup state (`never served` badge). This document owns the _definition_ of that state (see §3.6) so both surfaces use identical language.
- **Doc 03 (overview):** the checklist is a section of the overview page. This document designs the checklist card's interior; doc 03 owns where it sits in the page stack. Do not duplicate embed snippets or verification UI into other overview widgets.
- **Doc 04 (widget detail):** per-widget verification status on the widget's overview tab stays — it is the permanent home after first-run onboarding completes. Same component, same copy.

---

# PART 1 — AUTH PAGES (P3 — deliberately light)

The auth pages are not the funnel bottleneck — they are a leak risk, not a conversion surface. The question is polish level, not reinvention.

## Approach A — Refined minimal card (evolution of current)

Keep the centered card. Invest in state quality, not layout novelty.

### A @ 360px — sign in, resting state

```
┌────────────────────────────────────┐
│                                    │
│            ◆ AnnounceIt            │
│    (wordmark + one-line promise:   │
│     "Update your site from your    │
│      phone.")                      │
│                                    │
│  ┌──────────────────────────────┐  │
│  │ Sign in                      │  │
│  │                              │  │
│  │ Email                        │  │
│  │ ┌──────────────────────────┐ │  │
│  │ │                          │ │  │
│  │ └──────────────────────────┘ │  │
│  │ Password                     │  │
│  │ ┌──────────────────────────┐ │  │
│  │ │                          │ │  │
│  │ └──────────────────────────┘ │  │
│  │                              │  │
│  │ ┌─[✓]─Turnstile────────────┐ │  │
│  │ │  (managed challenge,     │ │  │
│  │ │   min-height reserved)   │ │  │
│  │ └──────────────────────────┘ │  │
│  │                              │  │
│  │ ┌──────────────────────────┐ │  │
│  │ │         Sign in          │ │  │
│  │ └──────────────────────────┘ │  │
│  │                              │  │
│  │  ────────── or ──────────    │  │
│  │                              │  │
│  │ ┌──────────────────────────┐ │  │
│  │ │   Continue with Google   │ │  │
│  │ └──────────────────────────┘ │  │
│  │                              │  │
│  │   New here? Create account   │  │
│  │   Forgot your password?      │  │
│  └──────────────────────────────┘  │
└────────────────────────────────────┘
```

### A @ 1280px — same card, no layout change

```
┌────────────────────────────────────────────────────────────────┐
│                                                                │
│                                                                │
│                     ┌────────────────────┐                     │
│                     │   ◆ AnnounceIt     │                     │
│                     │  Sign in           │   ← card stays      │
│                     │  [email          ] │     max-w-md,        │
│                     │  [password       ] │     vertically       │
│                     │  [turnstile      ] │     centered;        │
│                     │  [=== Sign in ===] │     generous         │
│                     │  ───── or ─────    │     negative space   │
│                     │  [== Google ====] │                     │
│                     └────────────────────┘                     │
│                                                                │
│     (subtle brand-tinted background texture — token-driven,    │
│      e.g. bg-surface with faint primary radial, dark-mode safe)│
└────────────────────────────────────────────────────────────────┘
```

The card never widens. At 1280px+ the only investment is ambient: brand-mark polish and a quiet background treatment so the page doesn't look unfinished.

### States matrix (applies to all auth pages)

**Loading** — submit button enters busy state: spinner + verb-progressive label ("Signing in…"), full form disabled, _values preserved_. Never clear inputs on failure. Google button disabled while either flow is in flight.

```
│ ┌──────────────────────────┐
│ │  ⟳  Signing in…          │   ← spinner inside button, aria-busy on form
│ └──────────────────────────┘
```

**Server error** — banner inside the card, above the form, focus moved to it (`tabIndex={-1}` + `role="alert"`), human copy:

```
│ ┌────────────────────────────────────────┐
│ │ ⚠ Incorrect email or password.         │  ← tone="error", NOT raw
│ └────────────────────────────────────────┘     Supabase error strings
```

Map known failure classes to copy: invalid credentials, unverified email (link to `/verify-email` inline!), rate limited, network failure. Raw exception messages are the current intern-grade tell.

**Field validation** — validate on submit, show inline under the field with `aria-invalid` + `aria-describedby` (the confirm-password pattern already does this — extend it to all fields):

```
│ Password
│ ┌──────────────────────────┐
│ │ ••••                     │  ← border-danger
│ └──────────────────────────┘
│ ⚠ At least 8 characters.       ← text-danger, aria-live polite
```

**Turnstile states** — currently invisible when broken. Three states needed:

```
solved/ok:      ┌────────────────────────────┐
                │ [✓ widget iframe, compact] │  ← normal render
                └────────────────────────────┘

loading:        ┌────────────────────────────┐
                │ ░░░ skeleton, min-h-16 ░░░ │  ← reserved space, no CLS
                └────────────────────────────┘

load error:     ┌────────────────────────────┐
                │ ⚠ Security check didn't    │  ← wire onError! show
                │ load. [Retry] — you can    │    retry; submit stays
                │ still try signing in.      │    enabled (server decides)
                └────────────────────────────┘
```

**Mobile keyboard behavior** — types are already correct; the delta is tuning:

| Field | Attributes |
| --- | --- |
| email | `type=email autocomplete=email autocapitalize=none spellcheck=false enterkeyhint=next` |
| password (sign in) | `autocomplete=current-password enterkeyhint=go` |
| password (sign up/reset) | `autocomplete=new-password enterkeyhint=next` (+`go` on confirm) |
| name | `autocomplete=name enterkeyhint=next` |

`enterkeyhint=go` on the final field is a real mobile win: the keyboard's action button submits instead of hiding. No autofocus on mobile — popping the keyboard before the user has read the heading is hostile. Desktop may autofocus email.

**Verify email** — add visibility-triggered refresh: when the tab regains focus, call `refresh()` automatically. The user clicked the email link in another tab/client and came back — that exact moment should resolve without a tap. Keep the manual button as fallback. This is the highest-value single auth change in this document relative to effort, because verification is a hard gate in the activation chain.

## Approach B — Split-screen with product panel (desktop-only addition)

### B @ 1280px — sign up

```
┌────────────────────────────────────────────────────────────────────┐
│ ┌─────────────────────────┐  ┌───────────────────────────────────┐ │
│ │                         │  │         ◆ AnnounceIt              │ │
│ │   "Update your website  │  │  ┌─────────────────────────────┐  │ │
│ │   from your phone       │  │  │ Create your account         │  │ │
│ │   without touching      │  │  │                             │  │ │
│ │   your website."        │  │  │ Name (optional)             │  │ │
│ │                         │  │  │ [________________________]  │  │ │
│ │   ── how it works ──    │  │  │ Email                       │  │ │
│ │   1. Paste one snippet  │  │  │ [________________________]  │  │ │
│ │   2. Publish from       │  │  │ Password                    │  │ │
│ │      anywhere           │  │  │ [________________________]  │  │ │
│ │   3. Your site updates  │  │  │ Confirm password            │  │ │
│ │      itself             │  │  │ [________________________]  │  │ │
│ │                         │  │  │ [turnstile________________] │  │ │
│ │   (product screenshot / │  │  │ [====== Create account ====]│  │ │
│ │    widget render in a   │  │  │ ─────────── or ───────────  │  │ │
│ │    phone frame, muted   │  │  │ [==== Continue w/ Google ==]│  │ │
│ │    tokens)              │  │  │                             │  │ │
│ │                         │  │  │ Have an account? Sign in    │  │ │
│ └─────────────────────────┘  │  └─────────────────────────────┘  │ │
│                              └───────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────┘
```

### B @ 360px — panel collapses away entirely

```
┌────────────────────────────────────┐
│      ◆ AnnounceIt                  │
│      "Update your website from     │
│       your phone."                 │  ← promise line only; the 3-step
│                                    │    how-it-works is NOT shown
│  ┌──────────────────────────────┐  │    (mobile sign-up is already
│  │ Create your account          │  │    long — never push the form
│  │ [name / email / pw / confirm]│  │    below the fold)
│  │ ...same as Approach A...     │  │
│  └──────────────────────────────┘  │
└────────────────────────────────────┘
```

## Auth recommendation

**Ship Approach A. Approach B is optional polish, not a fork.**

Rationale against TTFVE: the sign-up page is the funnel entrance, but users arrive pre-sold by whatever marketing brought them; the auth pages' job is to not leak. Approach A's deltas (focus-managed errors, mapped error copy, field validation, Turnstile error state, keyboard tuning, auto-refreshing verify-email) are all leak-fixes. Approach B's split panel is persuasion — valuable only if sign-up abandonment proves measurable _after_ A ships. If B is ever built, it must collapse to exactly A at <768px with zero form regression.

One cheap exception: adopt B's one-line promise under the wordmark in Approach A on sign-up only. It costs one `<p>` and is the only marketing the auth layout should carry at P3.

---

# PART 2 — ONBOARDING (the important one)

## 2.1 The funnel, restated

```
sign up → create widget → publish content ─┐
                      └→ install embed ────┴→ verified live (firstServedAt)
```

Publish and install are **independent parallel tasks**; only verification is sequenced (it requires install). The current UI forces a serial order that the facts don't require. Every approach below must handle: the user who installs first, the user who publishes first, and the user who does everything on a phone.

## 2.2 Step model proposal (shared across approaches)

Compress five steps to four honest ones, and drop the serial-block rule:

```
  1. Create your widget          factual (widget exists)
  2. Publish an announcement     factual (published row exists)   ─┐ independent:
  3. Put it on your website      self-reported THEN factual       ─┘ either order
  4. Confirm it's live           factual ONLY (firstServedAt)
```

- Copy+install merge into one step — "copy" is a sub-action of installing, not a milestone. The local `copied`/`installed` marks still exist but become _progress hints within step 3_ ("Snippet copied ✓ — now paste it into your site builder"), not checklist rows.
- Steps 2 and 3 may both be "current" simultaneously. This requires relaxing `deriveOnboardingProgress`'s single-current block — a pure-function change, no backend work.
- Step 4 has zero self-report path. It is the product's core promise ("we can tell when you're live") and must stay factual.

## 2.3 Approach A — Inline pipeline: the overview IS the setup flow

Creation leaves the dialog entirely. For a user with no verified widget, the top of the overview page is a single pipeline card that performs creation inline, then morphs through the remaining steps. No wizard, no modal, no navigation away until content publishing (which needs the composer).

### A @ 360px — fresh account, step 1

```
┌──────────────────────────────────┐
│░ Overview                        │
│░                                 │
│  ┌─▣─────────────────────────┐   │
│  │ Get your widget live       │   │
│  │ 0 of 4 steps               │   │
│  │ ░░░░░░░░░░░░░░░░░░░░░░░░░  │   │
│  │                            │   │
│  │ ● 1. Create your widget    │   │
│  │ ┌────────────────────────┐ │   │
│  │ │ What should we call it?│ │   │
│  │ │ ┌────────────────────┐ │ │   │
│  │ │ │ Homepage banner    │ │ │   │  ← one input, placeholder
│  │ │ └────────────────────┘ │ │   │    "e.g. Product updates"
│  │ │ Type: Announcement     │ │   │  ← stated as fact, no picker
│  │ │ [=== Create widget ==] │ │   │
│  │ └────────────────────────┘ │   │
│  │                            │   │
│  │ ○ 2. Publish an            │   │
│  │      announcement          │   │  ← collapsed, one line each
│  │ ○ 3. Put it on your        │   │
│  │      website               │   │
│  │ ○ 4. Confirm it's live     │   │
│  └────────────────────────────┘   │
│                                   │
│  (rest of overview page below,    │
│   dimmed/quiet until activated)   │
└───────────────────────────────────┘
```

### A @ 360px — step 3 expanded (the critical frame)

```
│ ● 1. Create your widget      ✓   │
│ ○ 2. Publish an announcement     │  ← still open, both 2&3 current
│ ● 3. Put it on your website      │
│ ┌──────────────────────────────┐ │
│ │ 1. Copy your snippet:        │ │
│ │ ┌──────────────────────────┐ │ │
│ │ │<div data-announceit="abc…│ │ │  ← 2-row code box, mono,
│ │ │<script src="…"></script> │ │ │    tap-to-select, NOT a
│ │ └──────────────────────────┘ │ │    textarea (see note below)
│ │ [📋 Copy embed code]         │ │  ← primary button, full width
│ │ ✓ Copied 2:41 PM             │ │  ← live-region feedback +
│ │                              │ │    local mark timestamp
│ │ 2. Paste it where the widget │ │
│ │    should appear. How?       │ │
│ │ ┌──────────────────────────┐ │ │
│ │ │ My site is on: [Wordpress▾]│ │  ← platform picker (Select)
│ │ └──────────────────────────┘ │ │
│ │ ┌─WordPress steps──────────┐ │ │
│ │ │ 1. Edit the page         │ │ │  ← 3-4 concrete steps per
│ │ │ 2. Add a "Custom HTML"   │ │ │    platform, short imperative
│ │ │    block where you want  │ │ │    sentences, no jargon
│ │ │    the feed              │ │ │
│ │ │ 3. Paste the snippet     │ │ │
│ │ │ 4. Update/publish        │ │ │
│ │ └──────────────────────────┘ │ │
│ │ [✓ I've pasted it — check]   │ │  ← self-report advances hint,
│ └──────────────────────────────┘ │    moves focus to step 4
│ ○ 4. Confirm it's live           │
```

### A @ 360px — step 4, verifying (auto-check active)

```
│ ● 4. Confirm it's live           │
│ ┌──────────────────────────────┐ │
│ │ ⟳ Watching for your widget   │ │
│ │   to appear on your site…    │ │
│ │                              │ │
│ │ Open your published page in  │ │
│ │ another tab — we'll detect   │ │
│ │ it here automatically.       │ │
│ │                              │ │
│ │ [Check now]  auto-checking   │ │  ← manual + auto, both shown
│ │              every ~10s      │ │
│ └──────────────────────────────┘ │
```

### A @ 360px — verified (completion beat)

```
│ ● 4. Confirm it's live       ✓   │
│ ┌──────────────────────────────┐ │
│ │ 🎉 Your widget is live.      │ │
│ │ First served today at 2:47PM │ │
│ │                              │ │
│ │ If you haven't yet:          │ │  ← dangling parallel step,
│ │ [Publish an announcement]    │ │    gently re-pointed
│ └──────────────────────────────┘ │
```

When all four complete, the whole pipeline card performs a collapse animation (reduced-motion: simple fade) and is replaced by the normal overview content. The per-widget verification status on the widget detail page is the permanent record.

### A @ 768px — two-column interior, same card

```
┌────────────────────────────────────────────────────────────────┐
│  Get your widget live                            2 of 4 steps  │
│  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░                  │
│ ┌───────────────────┬────────────────────────────────────────┐ │
│ │ ✓ 1. Create       │  CURRENT STEP DETAIL PANE              │ │
│ │ ○ 2. Publish      │                                        │ │
│ │ ● 3. Install   ◄──│  (snippet box, copy button, platform   │ │
│ │ ○ 4. Confirm live │   picker, per-platform steps)          │ │
│ │                   │                                        │ │
│ │  step rail,       │  Detail pane shows whichever step is   │ │
│ │  always visible   │  active; tapping another step title    │ │
│ │                   │  switches panes (accordion→tab-like)   │ │
│ └───────────────────┴────────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────┘
```

### A @ 1280px / 1920px

```
┌──────────────────────────────────────────────────────────────────────────┐
│░│ Overview                                                               │
│░│ ┌────────────────────────────────────────────────────────────────┐     │
│░│ │ Get your widget live                          2 of 4 steps     │     │
│░│ │ ▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░                  │     │
│░│ │ ┌─────────────┬───────────────────────┬──────────────────────┐ │     │
│░│ │ │ ✓ 1. Create │ snippet + copy        │ platform picker +    │ │     │
│░│ │ │ ○ 2. Publish│ ─────────────────     │ per-platform steps   │ │     │
│░│ │ │ ● 3. Install│ the two sub-parts of  │ (scannable column    │ │     │
│░│ │ │ ○ 4. Confirm│ step 3 side-by-side   │  layout)             │ │     │
│░│ │ └─────────────┴───────────────────────┴──────────────────────┘ │     │
│░│ └────────────────────────────────────────────────────────────────┘     │
│░│                                                                        │
│░│ (overview content below — see doc 03)                                  │
└──────────────────────────────────────────────────────────────────────────┘
```

At 1920px the card caps at a comfortable max-width (~1100px) — a setup pipeline should never span a wide monitor; line lengths in the instruction column die past ~70ch.

**Approach A pros:** zero dialogs; creation is one input and one tap (biggest single TTFVE cut); the funnel spine is one visual object with a progress bar; nothing is ever hidden behind navigation; mobile-native (one thumb-scroll column). **Cons:** the overview page bears first-run complexity (doc 03 must reserve the slot); inline creation means the widgets page empty state needs a parallel path (must not strand users who start there — a compact version of the same inline creation, or deep-link back to overview); step-rail/pane responsive morph is the most complex component in this document.

## 2.4 Approach B — Compressed wizard + checklist hub

Keep the dialog but compress it ruthlessly, and make the checklist the durable home exactly as today — just better.

### Wizard compression: 4 steps → 1 screen + success screen

```
┌─ dialog, 360px (sheet-style: near-full-width, bottom-anchored) ─┐
│  New widget                                              [✕]    │
│                                                                 │
│  Name                                                           │
│  ┌──────────────────────────────────────────┐                   │
│  │ Homepage banner                          │                   │
│  └──────────────────────────────────────────┘                   │
│  Type: Announcement · You can design it after it's created.     │
│                                                                 │
│  ┌──────────────────────────────────────────┐                   │
│  │            Create widget                 │                   │
│  └──────────────────────────────────────────┘                   │
└─────────────────────────────────────────────────────────────────┘
```

Type picker deleted (one option exists — it is stated as a caption, not a choice; when a second type ships, it can return as a segmented control on this same screen). Appearance step deleted entirely (it was an info banner — the caption carries its message). On submit, the dialog transforms in place to the success/embed screen:

```
┌─ dialog after create, 360px ────────────────────────────┐
│  ✓ "Homepage banner" is ready                     [✕]   │
│                                                         │
│  Now put it on your site:                               │
│  ┌────────────────────────────────────┐                 │
│  │ <div data-announceit="abc…         │                 │
│  └────────────────────────────────────┘                 │
│  [📋 Copy embed code]                                   │
│                                                         │
│  Then either:                                           │
│  [Publish your first announcement]  ← primary, deep-    │
│  [I'll do it from the checklist]      links to composer │
│                                       ← closes dialog,  │
│  (verification status line at bottom: overview checklist│
│   "Not live yet — we'll detect it   in expanded state   │
│    automatically")                                      │
└─────────────────────────────────────────────────────────┘
```

The checklist on overview remains the hub, upgraded with: the platform picker + per-platform steps from Approach A, the auto-checking verification loop, and dual-current steps 2/3.

### B @ 768/1280 — checklist card (same interior at both widths)

```
┌──────────────────────────────────────────────────────────────┐
│  Get your first widget live                   2 of 4 steps   │
│  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░░░░░░░                  │
│                                                              │
│  ✓  Create a widget                                          │
│  ●  Publish your first announcement                          │
│     └ [Publish an announcement]                              │
│  ●  Put it on your website                                   │
│     └ snippet + copy + platform picker + steps               │
│       (single column at 768, two-column at 1280)             │
│  ○  Confirm it's live                                        │
└──────────────────────────────────────────────────────────────┘
```

**Pros:** smallest delta from current code — same components, rearranged; dialog compression is independently shippable; no new responsive container morph. **Cons:** the funnel spine still lives in two objects (dialog + checklist) and the dialog still closes over the embed code; creation still requires a trip to the widgets page (or a button somewhere); the checklist as a flat accordion lacks the pipeline "shape" that makes progress legible at a glance.

## 2.5 Approach C — Dedicated setup mode (`/setup` full-page takeover)

First-run users land on a distraction-free setup route: no app shell navigation, one step per screen, big tap targets, phone-first — patterned after mobile-app onboarding (Stripe/Vercel style). Completion drops you into the normal dashboard. Skippable but resumable; shell shows a "Finish setup" pill until verified (coordination point with doc 01).

### C @ 360px — step sequence (each is a full screen)

```
SCREEN 1 — welcome           SCREEN 2 — create            SCREEN 3 — publish
┌──────────────────────┐     ┌──────────────────────┐     ┌──────────────────────┐
│ ◆ AnnounceIt         │     │ ○○○○  step 1 of 4    │     │ ●●○○  step 2 of 4    │
│                      │     │                      │     │                      │
│ Let's get your       │     │ Name your widget     │     │ Say something        │
│ website updating     │     │                      │     │                      │
│ itself.              │     │ ┌──────────────────┐ │     │ Write the first      │
│                      │     │ │                  │ │     │ announcement your    │
│ About 5 minutes.     │     │ └──────────────────┘ │     │ visitors will see.   │
│ You'll need access   │     │                      │     │ ┌──────────────────┐ │
│ to your site's       │     │ This is just for you │     │ │title_____________│ │
| editor or builder.   │     │ — visitors never see │     │ │body______________│ │
│                      │     │ this name.           │     │ │__________________│ │
│ [=== Let's go ====]  │     │                      │     │ └──────────────────┘ │
│                      │     │ [=== Continue ====]  │     │ [== Publish & cont.=]│
│                      │     │                      │     │ [Skip for now →]     │
└──────────────────────┘     └──────────────────────┘     └──────────────────────┘

SCREEN 4 — install           SCREEN 5 — verifying          SCREEN 6 — live!
┌──────────────────────┐     ┌──────────────────────┐     ┌──────────────────────┐
│ ●●●○  step 3 of 4    │     │ ●●●○  checking…      │     │ 🎉 You're live.      │
│                      │     │                      │     │                      │
│ Put it on your site  │     │ ┌──────────────────┐ │     │ "Homepage banner"    │
│                      │     │ │ ⟳  big animated  │ │     │ served its first     │
│ ┌──────────────────┐ │     │ │    waiting       │ │     │ visitor at 2:47 PM.  │
│ │ snippet          │ │     │ │    indicator     │ │     │                      │
│ └──────────────────┘ │     │ └──────────────────┘ │     │ From now on, update  │
│ [📋 Copy]            │     │                      │     │ your site from here: │
│                      │     │ Open your published  │     │                      │
│ My site is on:       │     │ page in another tab. │     │ [== Go to dashboard=]│
│ [WordPress       ▾]  │     │ This screen updates  │     │ [Publish another]    │
│ ┌──────────────────┐ │     │ itself when we see   │     │                      │
│ │ platform steps   │ │     │ it.                  │     │                      │
│ └──────────────────┘ │     │ [Check now]          │     │                      │
│ [=== I've pasted it═]│     │ [I'm stuck →]        │     │                      │
└──────────────────────┘     └──────────────────────┘     └──────────────────────┘
```

### C @ 768px — centered narrow column, progress ring

```
┌──────────────────────────────────────────────────────────────┐
│                        ◆ AnnounceIt                          │
│                   ● ● ● ○   step 3 of 4                      │
│                                                              │
│              ┌──────────────────────────────┐                │
│              │  content column max-w-lg     │                │
│              │  (same as mobile, centered,  │                │
│              │   never widens — this is a   │                │
│              │   focused flow, not a page)  │                │
│              └──────────────────────────────┘                │
└──────────────────────────────────────────────────────────────┘
```

1280/1920 identical with more negative space — deliberately. Focused flows don't sprawl.

**Pros:** highest-focus experience; every screen exactly one job; the verification screen can be a true "waiting room" (the strongest auto-polling story — user is told to sit there); welcome screen sets time + prerequisite expectations ("you'll need access to your site editor") which prevents the worst abandonment cause: reaching the install step unprepared. **Cons:** a whole parallel navigation world to build and maintain (route, resume logic, skip logic, deep links); content composer doesn't fit the mold — embedding a stripped composer in setup duplicates the content surface; users who bail mid-setup need re-entry UX everywhere else anyway, so the checklist (or _some_ persistent presence) must still exist for stragglers. Risk: a user can "finish" setup while nothing is verified, or never see the setup because they closed it.

## 2.6 Verification feedback loop (shared design, all approaches)

The verification loop is the heart of TTFVE and deserves uniform behavior wherever it appears (pipeline step 4, checklist step, `/setup` screen 5, widget detail overview tab):

```
STATES (of Widget.firstServedAt + time since widget createdAt):

unverified-fresh (<24h since create):
┌──────────────────────────────────────────┐
│ ⟳ Not detected yet — that's normal.      │
│   Open your published page and this      │
│   updates automatically.                 │
│   [Check now]        auto-checking ◉     │
└──────────────────────────────────────────┘

unverified-stale (24h+ since create AND user has self-reported install):
┌──────────────────────────────────────────┐
│ ⚠ Still not detected, 3 days after       │
│   install. Usually one of these:         │
│   ▸ Page not published/saved in builder  │
│   ▸ Snippet pasted as visible text       │
│     instead of an embed/HTML element     │
│   ▸ Viewing the builder's preview —      │
│     open the real published URL          │
│   ▸ Ad/script blocker in your browser    │
│     (test in an incognito window)        │
│   ▸ Caching/optimization plugin stripped │
│     the script                           │
│   [Check now]  [Get help →]              │
└──────────────────────────────────────────┘

verified:
┌──────────────────────────────────────────┐
│ ✓ Live — first served Mar 14, 2:47 PM    │
└──────────────────────────────────────────┘
```

Behavior rules:

1. **Focus/visibility re-check (the key mechanic).** When the document regains visibility or focus and verification is pending, refetch widget data immediately. The canonical user loop is: copy snippet here → switch to site builder tab → paste/publish → visit page → _switch back_. That tab return is the moment of truth; it must never show stale data. Zero cost when verified.
2. **Light polling** only while: verification step is current AND document visible AND widget unverified — every ~10–15s, single widget-row refetch, stops permanently on success. No polling anywhere else in the app.
3. **Manual "Check now"** always available, with honest busy state and, on a still-negative result, _no_ punishment copy — just elapsed-time context.
4. **Copy honesty.** Keep the existing factual framing: this verifies the runtime served the widget to a browser-originated embed request, not that a specific page renders. But say it in human: "we saw your widget load on a real page visit" vs "this doesn't prove it's exactly where you want it — check the page yourself." Never claim "installed."
5. **Perceived flapping** (user sees the widget live, dashboard says unverified) is the only real flapping mode — `firstServedAt` is monotonic, so actual status can't regress. Handle it in the debug list: builder previews and crawlers don't count; their own visit in a blocker-free browser does. Once verified, the badge never comes down, which is correct: it marks first-ever serve, not current health. (Current health is an analytics question — out of scope here, noted for doc 04.)

## 2.7 Edge states

**Widget created, never embedded, days pass.** The checklist/pipeline persists — it must never time out, shame, or email-nag in v1 of the redesign. Copy escalation is time-aware but gentle: fresh state is neutral instructional; stale state (createdAt +72h, no install mark) adds one line: "Stuck on installation? The platform guide above covers the common snags — or [get help]." The widgets table (doc 02) carries a matching `Setup incomplete` badge on the row, defined identically: `firstServedAt == null && status == 'active'`. Draft widgets never show it — they aren't supposed to serve.

**Embed self-reported installed but unverified for days.** The stale-verification banner above. The five debug causes are ordered by real-world likelihood for non-technical users. If the data later shows one dominant cause, reorder. "Get help" deep-links to support with the widget id pre-filled so operators can check serve logs — a mailto or support route, whichever exists; not new backend.

**Verification flapping / confusion.** Covered in §2.6 rule 5. Additionally: multi-widget accounts — verification is per-widget; the checklist tracks the newest unverified widget (existing `targetWidgetId` logic, keep it), and the completion criterion stays "at least one widget verified + one announcement published." The checklist is about the _first_ activation only; second-widget setup help is doc 02/04 territory.

**The parallel-order problem.** User installs first, never publishes: verification still fires (empty active widget serves), checklist completes step 4 while step 2 sits open. Resolution: completion requires all four, but the pipeline celebrates verification with a re-point to publishing (frame in §2.3). User publishes first: no special handling needed — install step is unchanged.

**Phone-only user.** Every control in these frames is reachable one-handed: primary actions are full-width bottom-proximate buttons; the snippet copy button is large and adjacent to the snippet (no textarea-selection gymnastics — render the snippet in a read-only code box with tap-to-copy, keep the `CopyButton` as the primary affordance); the platform picker is a native-ish `Select`, not a hover accordion. Installing into a site builder from a phone is genuinely possible on Wix/Squarespace/WordPress mobile apps but painful — copy acknowledges reality: "If your site editor is easier on a computer, everything here is waiting for you when you sign in there." This is honest, costs nothing, and respects the product pitch rather than overpromising it.

## 2.8 Platform-specific install guidance (shared component)

Replace the flat bullet list with a picker + per-platform step cards. Content architecture, ordered by expected user base — validate against real signup data when available:

```
Platform options: WordPress · Squarespace · Wix · Webflow · Shopify · Plain HTML · Other

Each card: 3–5 numbered steps, imperative voice, names the EXACT UI element
("Custom HTML block", "Embed element", "Code Block"), ends with the universal
final step: "Publish/update the page, then open it in your browser."
"Other" shows: paste-in-HTML instruction + link to tell us your platform
(support request — data we want).
```

This guidance component is shared verbatim across wizard success screen, checklist step 3, `/setup` screen 4, and widget detail settings — one source, four placements.

---

# PART 3 — RECOMMENDATIONS

## Auth

**Adopt Approach A (refined minimal card).** Ship the states matrix as the actual deliverable — the layout barely changes, the state quality is the work. Priority order by leak-size-per-effort:

1. Auto-refresh verify-email on tab focus (unblocks a hard activation gate).
2. Mapped, human error copy + focus management (stop leaking users to raw Supabase strings).
3. Field-level validation with aria wiring (extend the existing confirm-password pattern).
4. Turnstile error/retry state (currently invisible failure).
5. Keyboard tuning (`enterkeyhint`, autocapitalize/spellcheck on email).
6. One-line product promise under the wordmark on sign-up.

Defer the split-screen panel (B) until sign-up abandonment is measured. Do not build it speculatively — it is persuasion for a problem we haven't confirmed.

## Onboarding

**Adopt Approach A (inline pipeline) as the direction, with B's compressed creation as the fallback position.**

Rationale, against TTFVE:

- **Creation cost drops to one input + one tap, in place.** The 4-step wizard charges three screen transitions for one string. This is the largest single friction cut and it is pure deletion — no new backend, no new data.
- **The funnel becomes one visual object** with a progress bar, instead of a dialog that closes over the embed code plus a checklist elsewhere plus status on a third page. Fragmentation is the current design's core defect.
- **The step rail/pane morph** (accordion at 360/768, rail+pane at 1280+) is the only complex new component, and it's a contained one. If its cost is challenged, B's flat accordion interior is an acceptable degradation of the same card — the pipeline shape is worth fighting for, but the _content_ of each step matters more.
- **Reject C** despite its superior focus: it duplicates navigation, composer, and re-entry logic, and the users who need onboarding most (the ones who bail) are exactly the ones a full-page flow serves worst — they need a persistent, resumable presence, which the overview pipeline already is. C's best ideas are portable into A: the welcome prerequisite-setting line, the verification "waiting room" copy, the completion celebration, skip-tolerant ordering.

**Regardless of approach, these five are non-negotiable because they attack TTFVE directly:**

1. Focus/visibility-triggered verification re-check (§2.6.1) — cheapest highest-value mechanic in this document.
2. Platform picker + per-platform install steps (§2.8) — attacks the single hardest step.
3. Time-aware escalation copy + ordered debug causes for stale unverified widgets (§2.6/§2.7).
4. Parallel steps 2/3 (relax single-current derivation) — stop enforcing an order the facts don't require.
5. Compress creation regardless of where it lives: one name input, type stated not picked, appearance deferred to designer.

## Coordination notes for sibling surfaces

- **Doc 01 (shell):** no onboarding chrome required. Optional future: a shell "Finish setup" affordance for accounts with zero verified widgets — if doc 01 wants it, source of truth is `deriveOnboardingProgress`, don't re-derive.
- **Doc 02 (widgets table):** row badge `Setup incomplete` ⟺ `firstServedAt == null && status == 'active'`. Badge click targets the widget's overview tab (doc 04), not the checklist — per-widget setup is a widget concern after first-run.
- **Doc 03 (overview):** reserves the top slot for the pipeline card while onboarding is incomplete; the card owns its own collapse/dismiss on completion. No other overview module may duplicate embed snippets, verification status, or setup CTAs.
- **Doc 04 (widget detail):** `EmbedVerificationStatus` evolves into the §2.6 state machine (fresh/stale/verified) and remains the permanent per-widget home. Same copy, same component — the checklist/pipeline consumes it rather than reimplementing it.

## Open questions to validate before build

1. Do empty published-less widgets actually serve (and thus verify)? If the runtime suppresses contentless payloads, step ordering matters more and the debug list needs a "publish something first" cause. _Check `apps/widget-runtime` behavior before finalizing step copy._
2. Is there any serve telemetry beyond `firstServedAt` worth surfacing in the stale-debug state (e.g. last serve attempt)? Currently assumed no — the debug list is static copy. If cheap per-widget data exists, the stale state could distinguish "never requested at all" (install problem) from "requested but not counted" (blocker/origin problem) — the single most diagnostic split. Worth a scoped API question before implementation.
