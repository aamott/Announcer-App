#!/usr/bin/env python3
"""Generate billing, analytics, and account mockup pages.

Shares the responsive shell markup with the other mockups so all pages
frame consistently: hidden sidebar <768px, icon rail 768-1023, expanded
264px sidebar >=1024, mobile bottom nav.
"""

import random
from datetime import date, timedelta

OUT = "/media/adam/extex/projects/Announcer-App/plans/ui-overhaul/mockup/"

# ---------------------------------------------------------------- shell ----

ICONS = {
    "overview": '<path d="M3 9.2 10 3l7 6.2"/><path d="M5 8v9h10V8"/><path d="M8.2 17v-4.5h3.6V17"/>',
    "widgets": '<rect x="3" y="3" width="6" height="6" rx="1.2"/><rect x="11" y="3" width="6" height="6" rx="1.2"/><rect x="3" y="11" width="6" height="6" rx="1.2"/><rect x="11" y="11" width="6" height="6" rx="1.2"/>',
    "content": '<rect x="4" y="3" width="12" height="14" rx="1.5"/><path d="M7 7h6M7 10h6M7 13h4"/>',
    "analytics": '<path d="M4 16V9M10 16V4M16 16v-5"/><path d="M3 17h14"/>',
    "billing": '<rect x="2.5" y="4.5" width="15" height="11" rx="1.5"/><path d="M2.5 8h15"/><path d="M6 12.5h4"/>',
    "account": '<circle cx="10" cy="7" r="3.2"/><path d="M4 16.5c1-3 3.2-4.5 6-4.5s5 1.5 6 4.5"/>',
}

LABELS = {
    "overview": "Overview",
    "widgets": "Widgets",
    "content": "Content",
    "analytics": "Analytics",
    "billing": "Billing",
    "account": "Account",
}


def svg(key):
    return (
        f'<svg class="h-5 w-5" viewBox="0 0 20 20" fill="none" stroke="currentColor" '
        f'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS[key]}</svg>'
    )


def side_link(key, active):
    label = LABELS[key]
    if key == active:
        return (
            f'<a href="#" aria-current="page" class="relative flex h-11 w-11 items-center justify-center rounded-control bg-canvas shadow-card '
            f'lg:h-auto lg:w-full lg:justify-start lg:gap-3 lg:py-2 lg:pl-4 lg:pr-3 lg:font-semibold lg:text-foreground">'
            f'<span class="absolute left-0 top-1.5 h-[calc(100%-12px)] w-[3px] rounded-full bg-primary" aria-hidden="true"></span>'
            f'<span class="text-primary lg:contents">{svg(key)}</span>'
            f'<span class="sr-only lg:not-sr-only">{label}</span></a>'
        )
    return (
        f'<a href="#" class="flex h-11 w-11 items-center justify-center rounded-control text-muted transition-feedback hover:text-foreground '
        f'lg:h-auto lg:w-full lg:justify-start lg:gap-3 lg:px-3 lg:py-2">{svg(key)}'
        f'<span class="sr-only lg:not-sr-only">{label}</span></a>'
    )


def bottom_link(key, active):
    label = LABELS[key]
    if key == active:
        return (
            f'<a href="#" aria-current="page" class="relative flex flex-col items-center justify-center gap-0.5 font-semibold text-primary">'
            f'<span class="absolute top-0 h-[3px] w-8 rounded-b-full bg-primary" aria-hidden="true"></span>{svg(key)}'
            f'<span class="text-micro">{label}</span></a>'
        )
    return (
        f'<a href="#" class="flex flex-col items-center justify-center gap-0.5 text-muted">{svg(key)}'
        f'<span class="text-micro">{label}</span></a>'
    )


def shell(active, breadcrumb, main_html, bottom_active=None):
    main_keys = ["overview", "widgets", "content", "analytics"]
    ws_keys = ["billing", "account"]
    main_links = "\n      ".join(side_link(k, active) for k in main_keys)
    ws_links = "\n      ".join(side_link(k, active) for k in ws_keys)
    bottom = "\n  ".join(bottom_link(k, bottom_active) for k in ["overview", "widgets", "content", "account"])
    return f"""<div class="flex min-h-screen">
  <!-- Simplified responsive shell: hidden <768, icon rail 768-1023, expanded 264px at >=1024 -->
  <aside class="sticky top-0 hidden h-screen shrink-0 flex-col items-center border-r border-border bg-surface md:flex md:w-[76px] lg:w-[264px] lg:items-stretch">
    <div class="flex h-16 w-full items-center justify-center border-b border-border lg:justify-start lg:gap-2 lg:px-5">
      <span class="flex h-8 w-8 items-center justify-center rounded-control bg-primary text-body font-bold text-primary-contrast lg:h-7 lg:w-7 lg:text-caption">A</span>
      <span class="hidden text-title font-semibold text-foreground lg:inline">AnnounceIt</span>
    </div>

    <nav class="flex w-full flex-1 flex-col items-center gap-1.5 overflow-y-auto py-4 lg:items-stretch lg:gap-0 lg:px-3" aria-label="Primary">
      <p class="hidden px-3 pb-1.5 text-micro font-semibold uppercase tracking-wider text-muted lg:block">Main</p>
      {main_links}

      <div class="my-2 h-px w-8 bg-border lg:hidden" role="separator"></div>
      <p class="hidden px-3 pb-1.5 pt-5 text-micro font-semibold uppercase tracking-wider text-muted lg:block">Workspace</p>
      {ws_links}
    </nav>
  </aside>

  <div class="flex min-w-0 flex-1 flex-col">
    <!-- Minimal utility bar: wayfinding + user menu only; page titles stay in content -->
    <header class="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-canvas px-4 md:h-16 md:px-6">
      <span class="flex items-center gap-2 md:hidden">
        <span class="flex h-7 w-7 items-center justify-center rounded-control bg-primary text-caption font-bold text-primary-contrast">A</span>
        <span class="text-title font-semibold text-foreground">AnnounceIt</span>
      </span>
      <nav class="hidden text-caption text-muted md:block" aria-label="Breadcrumb">
        <span class="font-semibold text-foreground">{breadcrumb}</span>
      </nav>
      <button type="button" class="flex items-center gap-2 rounded-control border border-border bg-surface px-2 py-1.5 transition-feedback hover:bg-canvas" aria-haspopup="menu">
        <span class="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-micro font-bold text-primary-contrast">MR</span>
        <span class="hidden text-caption text-muted lg:inline">maya@riverstonebakery.com</span>
        <svg class="h-3.5 w-3.5 text-muted" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5.5 7.5 4.5 4.5 4.5-4.5"/></svg>
      </button>
    </header>

    <main id="main" class="mx-auto w-full max-w-app flex-1 px-4 pb-24 pt-5 md:px-6 md:pb-6 md:pt-6">
{main_html}
    </main>
  </div>
</div>

<!-- Mobile bottom nav: core phone destinations only; Analytics/Billing stay in Account -->
<nav class="fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-4 border-t border-border bg-canvas pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Mobile primary">
  {bottom}
</nav>"""


def page(title, body):
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} — AnnounceIt mockup</title>
<link rel="stylesheet" href="assets/app.css">
</head>
<body class="bg-canvas text-foreground">

<a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-control focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-contrast">Skip to main content</a>

{body}

</body>
</html>
"""


def mockup_bar(label, links):
    anchors = "".join(f'<a class="text-primary underline" href="{href}">{text}</a>' for text, href in links)
    return f"""<!-- Mockup toolbar -->
<nav id="mockup-bar" class="fixed bottom-20 right-3 z-50 flex items-center gap-2 rounded-card border border-border bg-surface px-3 py-1.5 text-micro text-muted opacity-80 shadow-card md:bottom-3">
  <span class="font-semibold text-foreground">{label}</span>
  {anchors}
</nav>"""


def note(html):
    return (
        f'<div class="rounded-card border border-dashed border-primary bg-surface px-3 py-2 text-micro text-muted">{html}</div>'
    )


# ------------------------------------------------------------- fragments ----

def banner(tone, icon, title, body_html, actions_html=""):
    """AlertBanner-shaped banner following packages/ui AlertBanner markup."""
    return f"""<div role="alert" class="flex items-start gap-3 rounded-card border border-{tone} bg-surface px-4 py-3 text-caption text-foreground">
  <span aria-hidden="true" class="mt-1.5 size-2.5 shrink-0 rounded-full bg-{tone}"></span>
  <div class="min-w-0 flex-1">
    <div class="font-semibold">{icon} {title}</div>
    <div class="mt-0.5 text-muted">{body_html}</div>
    {actions_html}
  </div>
</div>"""


def meter(pct, tone):
    """Text-first meter: visual bar is supplementary to the text around it."""
    return f"""<div class="h-2.5 w-full overflow-hidden rounded-full bg-border" role="img" aria-hidden="true">
  <div class="h-full rounded-full bg-{tone}" style="width: {pct}%"></div>
</div>"""


BTN_PRIMARY = "inline-flex items-center justify-center gap-2 rounded-card border border-transparent bg-primary px-4 py-2 font-semibold text-primary-contrast transition-feedback"
BTN_SECONDARY = "inline-flex items-center justify-center gap-2 rounded-card border border-border bg-surface px-4 py-2 font-semibold text-foreground transition-feedback"
BTN_SM_PRIMARY = "inline-flex items-center justify-center gap-1.5 rounded-control border border-transparent bg-primary px-3 py-1.5 text-caption font-semibold text-primary-contrast transition-feedback"
BTN_SM_SECONDARY = "inline-flex items-center justify-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1.5 text-caption font-semibold text-foreground transition-feedback"

CARD = "rounded-card border border-border bg-surface p-4 shadow-card md:p-5"


# ------------------------------------------------------- billing fixture ----
# One narrative across the three billing variants: same account, same period.
#   healthy : accrued $9.00 of $12.00 cap (75%) — mid-period, no overage yet
#   warning : accrued $10.20 of $12.00 cap (85%) — PAYG overage accumulating
#   capped  : accrued $12.00 of $12.00 cap (100%) — billable usage paused

def billing_page(state):
    """Shared cost-control-console layout (Approach A) in three states."""
    if state == "healthy":
        accrued, cap, remaining, pct, tone = "$9.00", "$12.00", "$3.00", 75, "primary"
        base, payg = "$9.00", "$0.00"
        views, overage, incl_pct = "48,912", "0", 49
        banner_html = f"""{banner("success", "✓", "Billing healthy — no action needed",
            "Usage is within your included allowance and well under your spending cap.")}
      {note('<strong class="text-primary">Feedback note — all-clear banner:</strong> the canonical state table says the '
            '<strong>ok</strong> state renders <strong>no banner at all</strong> — cost health is already visible in the hero below. '
            'This success strip is shown only to ask: is an explicit all-clear reassuring, or noise on a page you visit rarely?')}"""
    elif state == "warning":
        accrued, cap, remaining, pct, tone = "$10.20", "$12.00", "$1.80", 85, "warning"
        base, payg = "$9.00", "$1.20"
        views, overage, incl_pct = "102,400", "2,400", 100
        banner_html = banner(
            "warning", "⚠", "Approaching your monthly spending cap",
            "You have used <strong class=\"text-foreground\">$10.20 of your $12.00 cap (85%)</strong>. "
            "Widgets continue serving unless the cap is reached.",
            f"""<div class="mt-2.5 flex flex-wrap gap-2">
        <button type="button" class="{BTN_SM_PRIMARY}">Adjust cap</button>
        <button type="button" class="{BTN_SM_SECONDARY}">Review usage</button>
      </div>""",
        )
    else:  # capped
        accrued, cap, remaining, pct, tone = "$12.00", "$12.00", "$0.00", 100, "danger"
        base, payg = "$9.00", "$3.00"
        views, overage, incl_pct = "106,000", "6,000", 100
        banner_html = banner(
            "danger", "⛔", "Monthly spending cap reached",
            "Additional billable widget usage is paused. Visitors see each widget's restricted state "
            "(blank by default) until the next billing period or until the cap is increased. "
            "Enforcement is best-effort.",
            f"""<div class="mt-2.5 flex flex-wrap gap-2">
        <button type="button" class="{BTN_SM_PRIMARY}">Raise spending cap</button>
        <button type="button" class="{BTN_SM_SECONDARY}">Review usage</button>
      </div>""",
        )

    cap_word = "Adjust spending cap" if state != "capped" else "Raise spending cap"

    usage_note = ""
    if state == "capped":
        usage_note = """
          <p class="mt-3 rounded-control border border-border bg-canvas px-3 py-2 text-micro text-muted">
            Usage after restriction is not billable. Public serving pauses on a best-effort basis —
            enforcement fails open, so the cap is protection, not a guarantee.
          </p>"""

    capped_dialog = ""
    if state == "capped":
        capped_dialog = f"""
      <!-- Cap adjustment dialog, rendered statically for feedback -->
      <section aria-label="Cap adjustment dialog preview">
        <h2 class="mb-2 text-title font-semibold text-foreground">Adjust spending cap — dialog</h2>
        <div class="max-w-lg rounded-card border border-border bg-surface shadow-card">
          <div class="flex items-center justify-between border-b border-border px-4 py-3">
            <span class="text-body font-semibold text-foreground">Adjust spending cap</span>
            <span class="text-muted" aria-hidden="true">✕</span>
          </div>
          <div class="flex flex-col gap-3 px-4 py-4 text-caption text-muted">
            <p>Your cap includes the monthly subscription and estimated pay-as-you-go charges.
               It is best-effort protection, not a guarantee.</p>
            <dl class="flex flex-col gap-1.5">
              <div class="flex items-baseline justify-between gap-4"><dt>Current accrued this period</dt><dd class="font-semibold tabular-nums text-foreground">$12.00</dd></div>
              <div class="flex items-baseline justify-between gap-4"><dt>Current cap</dt><dd class="font-semibold tabular-nums text-foreground">$12.00</dd></div>
            </dl>
            <label class="flex flex-col gap-1">
              <span class="font-semibold text-foreground">Monthly spending cap</span>
              <span class="flex items-center gap-1 rounded-control border border-border bg-canvas px-3 py-2 text-body text-foreground">$ <span class="font-semibold">10.00</span><span class="ml-1 text-micro text-muted">(typed value)</span></span>
            </label>
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-micro">Suggested:</span>
              <span class="rounded-control border border-border bg-surface px-2 py-0.5 text-micro font-semibold text-foreground">$15</span>
              <span class="rounded-control border border-border bg-surface px-2 py-0.5 text-micro font-semibold text-foreground">$25</span>
              <span class="rounded-control border border-border bg-surface px-2 py-0.5 text-micro font-semibold text-foreground">$50</span>
              <span class="rounded-control border border-primary bg-surface px-2 py-0.5 text-micro font-semibold text-primary">Custom</span>
            </div>
            <div role="alert" class="flex items-start gap-2 rounded-control border border-danger bg-surface px-3 py-2 text-caption text-foreground">
              <span aria-hidden="true" class="mt-1.5 size-2 shrink-0 rounded-full bg-danger"></span>
              <span><strong>This cap is already exceeded.</strong> Saving it may restrict widgets immediately.</span>
            </div>
            <div class="flex items-center justify-between gap-3 border-t border-border pt-3">
              <span class="text-micro">Pay as you go: <strong class="text-foreground">on</strong> — required for usage beyond 100,000 included monthly views.</span>
            </div>
          </div>
          <div class="flex justify-end gap-2 border-t border-border px-4 py-3">
            <button type="button" class="{BTN_SM_SECONDARY}">Cancel</button>
            <button type="button" class="inline-flex items-center justify-center gap-1.5 rounded-control border border-transparent bg-danger px-3 py-1.5 text-caption font-semibold text-danger-contrast transition-feedback">Save anyway</button>
          </div>
        </div>
        <div class="mt-2 max-w-lg">{note('<strong class="text-primary">Feedback note — already-exceeded confirmation:</strong> the dialog is shown '
              'statically with a typed value of <strong>$10.00</strong>, below the accrued <strong>$12.00</strong>, to surface the blocking warning. '
              'In the capped state a <em>lower</em> cap changes nothing visible (widgets are already restricted), but the same warning fires '
              'whenever a saved cap sits below accrued spend — including from the healthy state, where it would restrict widgets immediately. '
              'Is “Save anyway” in danger emphasis the right weight, or should this be a hard stop?')}</div>
      </section>
"""

    main = f"""      <!-- Page title -->
      <div class="mb-5">
        <h1 class="text-heading font-semibold text-foreground">Billing</h1>
        <p class="mt-0.5 text-body text-muted">Plan, usage, and spending.</p>
      </div>

      <!-- Account-level billing banner: directly under the heading, above all billing content -->
      <div class="mb-5 flex flex-col gap-2">
        {banner_html}
      </div>

      <!-- ============ HERO: current period cost control ============ -->
      <section class="{CARD} mb-5" aria-label="Current billing period">
        <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="text-title font-semibold text-foreground">Current period</h2>
          <span class="text-caption text-muted">Dec 1–31 · resets Dec 31</span>
        </div>
        <div class="grid gap-5 md:grid-cols-3 md:gap-6">
          <div>
            <h3 class="text-micro font-semibold uppercase tracking-wider text-muted">Accrued this period</h3>
            <p class="mt-1 text-heading font-semibold tabular-nums text-foreground">{accrued}</p>
            <dl class="mt-2 flex flex-col gap-1 text-caption text-muted">
              <div class="flex items-baseline justify-between gap-3"><dt>Base subscription</dt><dd class="tabular-nums text-foreground">{base}</dd></div>
              <div class="flex items-baseline justify-between gap-3"><dt>Est. pay as you go</dt><dd class="tabular-nums text-foreground">{payg}</dd></div>
            </dl>
            <p class="mt-2 text-micro text-muted">Estimate only — Stripe determines final charges.</p>
          </div>
          <div>
            <h3 class="text-micro font-semibold uppercase tracking-wider text-muted">Spending cap</h3>
            <p class="mt-1 text-body font-semibold tabular-nums text-foreground">{pct}% <span class="font-normal text-muted">of {cap}</span></p>
            <div class="mt-2">{meter(pct, tone)}</div>
            <p class="mt-2 text-caption text-muted"><span class="tabular-nums text-foreground">{accrued}</span> used · <span class="tabular-nums font-semibold text-foreground">{remaining}</span> remaining</p>
          </div>
          <div class="flex flex-col items-start gap-2">
            <h3 class="text-micro font-semibold uppercase tracking-wider text-muted">Plan</h3>
            <p class="text-body text-foreground"><span class="font-semibold">Standard</span> · <span class="inline-flex items-center rounded-control border border-transparent bg-success px-2 py-0.5 text-micro font-semibold text-success-contrast">Active</span></p>
            <p class="text-caption text-muted">$9.00/mo · renews Dec 31</p>
            <button type="button" class="{BTN_SM_PRIMARY} mt-1">{cap_word}</button>
          </div>
        </div>
      </section>

      <!-- ============ 2fr / 1fr GRID ============ -->
      <div class="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <div class="flex min-w-0 flex-col gap-5">

          <!-- Usage -->
          <section class="{CARD}" aria-label="Usage this period">
            <h2 class="text-title font-semibold text-foreground">Usage this period</h2>
            <div class="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span class="text-heading font-semibold tabular-nums text-foreground">{views}</span>
              <span class="text-caption text-muted">billable views · across widgets you own</span>
            </div>
            <div class="mt-3">
              <div class="mb-1.5 flex items-baseline justify-between gap-3 text-caption">
                <span class="text-muted">Included allowance — 100,000 views/mo</span>
                <span class="font-semibold tabular-nums text-foreground">{incl_pct}%</span>
              </div>
              {meter(incl_pct, "primary")}
            </div>
            <dl class="mt-3 flex flex-col gap-1 text-caption text-muted">
              <div class="flex items-baseline justify-between gap-3"><dt>Overage views (pay as you go)</dt><dd class="tabular-nums text-foreground">{overage}</dd></div>
              <div class="flex items-baseline justify-between gap-3"><dt>Est. PAYG at $0.0005/view</dt><dd class="tabular-nums text-foreground">{payg}</dd></div>
            </dl>
            {usage_note}
            <div class="mt-3 flex flex-wrap items-center gap-3">
              <a href="#" class="text-caption font-semibold text-primary underline">View analytics</a>
            </div>
            <ul class="mt-3 list-disc pl-5 text-micro text-muted">
              <li>Included allowance resets Dec 31.</li>
              <li>Analytics are informational, not the billing ledger.</li>
            </ul>
          </section>

          <!-- Invoices: reserved slot, no fake rows -->
          <section class="{CARD}" aria-label="Invoices">
            <h2 class="text-title font-semibold text-foreground">Invoices</h2>
            <div class="mt-3 rounded-control border border-dashed border-primary bg-canvas px-3 py-3 text-micro text-muted">
              <strong class="text-primary">Designed but hidden until Stripe support:</strong>
              no invoice or receipt endpoint exists today, so this section renders nothing in v1 — not even sample rows.
              The reserved slot is a compact table (Date / Description / Amount / Status / Receipt) once the Stripe
              Billing Portal or an invoice API lands.
            </div>
          </section>

          <!-- Overage controls -->
          <section class="{CARD}" aria-label="Overage controls">
            <h2 class="text-title font-semibold text-foreground">Overage controls</h2>
            <dl class="mt-3 flex flex-col gap-2.5 text-caption">
              <div class="flex items-center justify-between gap-4">
                <dt class="text-muted">Pay as you go</dt>
                <dd><span class="inline-flex items-center gap-1.5 font-semibold text-foreground"><span class="inline-flex h-5 w-9 items-center rounded-full bg-primary px-0.5"><span class="ml-auto h-4 w-4 rounded-full bg-primary-contrast"></span></span>On</span></dd>
              </div>
              <div class="flex items-center justify-between gap-4">
                <dt class="text-muted">Overage rate</dt>
                <dd class="tabular-nums text-foreground">$0.0005 per view</dd>
              </div>
              <div class="flex items-center justify-between gap-4">
                <dt class="text-muted">Monthly spending cap</dt>
                <dd class="font-semibold tabular-nums text-foreground">{cap}</dd>
              </div>
            </dl>
            <div class="mt-4">
              <button type="button" class="{BTN_SM_SECONDARY}">Edit controls</button>
            </div>
          </section>
          {capped_dialog}
        </div>

        <!-- Right rail -->
        <div class="flex min-w-0 flex-col gap-5">

          <!-- Compact plan management -->
          <section class="{CARD}" aria-label="Plan">
            <h2 class="text-title font-semibold text-foreground">Plan</h2>
            <div class="mt-3 flex flex-col divide-y divide-border">
              <div class="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p class="text-body font-semibold text-foreground">Standard <span class="ml-1 text-caption text-muted">$9/mo</span></p>
                  <p class="text-micro text-muted">100k views · 5 widgets · 5 collaborators</p>
                </div>
                <span class="inline-flex shrink-0 items-center rounded-control border border-transparent bg-primary px-2 py-0.5 text-micro font-semibold text-primary-contrast">Current plan</span>
              </div>
              <div class="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p class="text-body font-semibold text-foreground">Premium <span class="ml-1 text-caption text-muted">$29/mo</span></p>
                  <p class="text-micro text-muted">1m views · 10 widgets · unlimited collaborators</p>
                </div>
                <button type="button" class="{BTN_SM_SECONDARY} shrink-0">Upgrade</button>
              </div>
              <div class="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p class="text-body font-semibold text-foreground">Free <span class="ml-1 text-caption text-muted">$0</span></p>
                  <p class="text-micro text-muted">10k views · 2 widgets · 1 collaborator</p>
                </div>
                <button type="button" class="{BTN_SM_SECONDARY} shrink-0">Downgrade</button>
              </div>
            </div>
            <p class="mt-2 text-micro text-muted">Plan changes confirm in a dialog with proration and downgrade consequences — no native browser confirms.</p>
          </section>

          <!-- Payment method: reserved slot -->
          <section class="{CARD}" aria-label="Payment method">
            <h2 class="text-title font-semibold text-foreground">Payment method</h2>
            <div class="mt-3 rounded-control border border-dashed border-primary bg-canvas px-3 py-3 text-micro text-muted">
              <strong class="text-primary">Designed but hidden until Stripe support:</strong>
              no endpoint exposes card brand/last4 today, so v1 renders nothing here — no fake “Visa •••• 4242”.
              Target slot: card summary + Manage via Stripe Billing Portal.
            </div>
          </section>

          <!-- Stripe note -->
          <p class="px-1 text-micro text-muted">
            Final charges are determined by Stripe — the billing source of truth.
            Accrued and PAYG figures on this page are informational estimates, and spending-cap
            enforcement is best-effort: it fails open if billing data cannot be loaded.
          </p>
        </div>
      </div>
"""
    return main


billing_links = [
    ("healthy", "billing-healthy.html"),
    ("warning 85%", "billing-warning.html"),
    ("capped", "billing-capped.html"),
    ("index", "index.html"),
]

for state, suffix, desc in [
    ("healthy", "billing-healthy.html", "Billing — healthy cost-control console"),
    ("warning", "billing-warning.html", "Billing — 85% spending-cap warning"),
    ("capped", "billing-capped.html", "Billing — spending cap reached"),
]:
    body = shell("billing", "Billing", billing_page(state))
    body += "\n\n" + mockup_bar("Billing:", billing_links)
    with open(OUT + suffix, "w") as f:
        f.write(page(desc, body))

print("billing pages written")

# ------------------------------------------------------------ analytics ----

# 30 days of daily views, Nov 18 – Dec 17. Holiday Sale season: weekday baseline
# with a spike around Dec 12. Values are fixed for reproducibility.
random.seed(42)
start = date(2025, 11, 18)
days = [start + timedelta(days=i) for i in range(30)]

base_pattern = []
for d in days:
    wd = d.weekday()
    v = 720 + random.randint(-90, 130)
    if wd >= 5:  # weekend dip
        v = int(v * 0.62)
    base_pattern.append(v)

# Holiday sale spike peaking Dec 12
for d, i in ((date(2025, 12, 8), None),):
    pass
spike = {date(2025, 12, 8): 1.25, date(2025, 12, 9): 1.4, date(2025, 12, 10): 1.55,
         date(2025, 12, 11): 1.7, date(2025, 12, 12): 2.1, date(2025, 12, 13): 1.5,
         date(2025, 12, 14): 1.2}
daily = []
for d, v in zip(days, base_pattern):
    daily.append(int(v * spike.get(d, 1.0)))

total = sum(daily)
avg = round(total / 30)
peak = max(daily)
peak_day = days[daily.index(peak)]

# Per-widget split, must sum exactly to total.
w_names = ["Holiday Sale Banner", "Homepage Hero", "Product Updates", "Event Promo"]
w_share = [0.57, 0.25, 0.12, 0.06]
w_views = [round(total * s) for s in w_share]
w_views[0] += total - sum(w_views)  # exact reconciliation on the largest widget
w_alltime = [38204, 14890, 9432, 1218]
# all-time must be >= 30d per widget; bump if needed
w_alltime = [max(a, v) for a, v in zip(w_alltime, w_views)]


def fmt(n):
    return f"{n:,}"


def bars(values, gap):
    """Render a set of CSS bars. heights normalized to this binning's max."""
    mx = max(values) or 1
    out = []
    for v in values:
        h = max(2, round(v / mx * 100)) if v else 1
        out.append(
            f'<div class="flex-1 rounded-t-sm bg-primary" style="height: {h}%" title="{fmt(v)} views"></div>'
        )
    return f'<div class="flex h-32 items-end gap-{gap}" aria-hidden="true">' + "".join(out) + "</div>"


# Desktop: 30 daily bars; tablet: 15 two-day bins; phone: 10 three-day bins.
bins15 = [sum(daily[i:i + 2]) for i in range(0, 30, 2)]
bins10 = [sum(daily[i:i + 3]) for i in range(0, 30, 3)]

chart = f"""
            <!-- Phone: 10 three-day bins -->
            <div class="md:hidden">{bars(bins10, 1)}</div>
            <!-- Tablet: 15 two-day bins -->
            <div class="hidden md:block lg:hidden">{bars(bins15, 1)}</div>
            <!-- Desktop: 30 daily bars -->
            <div class="hidden lg:block">{bars(daily, 0.5)}</div>
"""

# Data table rows (disclosure content) — full daily data regardless of binning.
rows = "\n".join(
    f'                  <tr class="border-b border-border last:border-0"><td class="py-1.5 pr-6 text-muted">{d.strftime("%b %-d")}</td><td class="py-1.5 text-right tabular-nums text-foreground">{fmt(v)}</td></tr>'
    for d, v in sorted(zip(days, daily), reverse=True)
)

def analytics_page(mobile_notes=False):
    extra_note = ""
    if mobile_notes:
        extra_note = note(
            '<strong class="text-primary">Feedback note — phone binning:</strong> at 360px the chart renders '
            '<strong>10 three-day bins</strong> (resize across 768/1024 to see 15 two-day and 30 daily bins). '
            'No horizontal scrolling chart. Bars are decorative; the disclosure table below is the accessible equivalent. '
            'Per-widget comparison becomes stacked rows rather than a table at this width — is the share bar still worth the space?'
        )

    widget_rows_mobile = ""
    widget_rows_table = ""
    for name, v, at in zip(w_names, w_views, w_alltime):
        share = round(v / total * 100)
        barw = max(2, round(v / w_views[0] * 100))
        widget_rows_table += f"""
              <tr class="transition-feedback hover:bg-canvas">
                <td class="px-4 py-3"><a href="#" class="font-semibold text-primary hover:underline">{name}</a></td>
                <td class="px-3 py-3 text-right tabular-nums text-foreground">{fmt(v)}</td>
                <td class="px-3 py-3">
                  <div class="flex items-center gap-2">
                    <div class="h-2 w-24 overflow-hidden rounded-full bg-border" aria-hidden="true"><div class="h-full rounded-full bg-primary" style="width: {barw}%"></div></div>
                    <span class="text-caption tabular-nums text-muted">{share}%</span>
                  </div>
                </td>
                <td class="px-3 py-3 text-right tabular-nums text-muted">{fmt(at)}</td>
                <td class="px-3 py-3 text-right"><a href="#" class="whitespace-nowrap text-caption font-semibold text-primary">Widget analytics →</a></td>
              </tr>"""
        widget_rows_mobile += f"""
            <div class="py-3">
              <div class="flex items-baseline justify-between gap-3">
                <a href="#" class="font-semibold text-primary">{name}</a>
                <span class="tabular-nums font-semibold text-foreground">{fmt(v)}</span>
              </div>
              <div class="mt-1.5 flex items-center gap-2">
                <div class="h-2 flex-1 overflow-hidden rounded-full bg-border" aria-hidden="true"><div class="h-full rounded-full bg-primary" style="width: {barw}%"></div></div>
                <span class="text-micro tabular-nums text-muted">{share}% of range</span>
              </div>
              <div class="mt-1 flex items-center justify-between text-micro text-muted">
                <span>All time {fmt(at)}</span>
                <a href="#" class="font-semibold text-primary">Widget analytics →</a>
              </div>
            </div>"""

    return f"""      <!-- Page title + range picker -->
      <div class="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 class="text-heading font-semibold text-foreground">Analytics</h1>
          <p class="mt-0.5 text-body text-muted">Views across widgets you can access.</p>
        </div>
        <div role="group" aria-label="Range" class="inline-flex rounded-control border border-border bg-surface p-0.5 shadow-card">
          <button type="button" aria-pressed="false" class="rounded-control px-3 py-1.5 text-caption font-semibold text-muted transition-feedback hover:text-foreground">7D</button>
          <button type="button" aria-pressed="true" class="rounded-control bg-primary px-3 py-1.5 text-caption font-semibold text-primary-contrast">30D</button>
          <button type="button" aria-pressed="false" class="rounded-control px-3 py-1.5 text-caption font-semibold text-muted transition-feedback hover:text-foreground">Month</button>
          <button type="button" aria-pressed="false" class="rounded-control px-3 py-1.5 text-caption font-semibold text-muted transition-feedback hover:text-foreground">All</button>
        </div>
      </div>

      <div class="mb-5 flex flex-col gap-2">
        {note('<strong class="text-primary">Feedback note — ranges:</strong> fixed segmented ranges only '
              '(<strong>7D / 30D / Month / All</strong>, default 30D; Month = current UTC calendar month). '
              'No custom date picker in v1. Selected segment uses <span class="font-mono">aria-pressed</span> — never color alone.')}
        {extra_note}
      </div>

      <!-- Summary stat cards -->
      <div class="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div class="{CARD}">
          <h2 class="text-micro font-semibold uppercase tracking-wider text-muted">Views · 30 days</h2>
          <p class="mt-1 text-heading font-semibold tabular-nums text-foreground">{fmt(total)}</p>
        </div>
        <div class="{CARD}">
          <h2 class="text-micro font-semibold uppercase tracking-wider text-muted">Average / day</h2>
          <p class="mt-1 text-heading font-semibold tabular-nums text-foreground">{fmt(avg)}</p>
        </div>
        <div class="{CARD}">
          <h2 class="text-micro font-semibold uppercase tracking-wider text-muted">Peak day</h2>
          <p class="mt-1 text-heading font-semibold tabular-nums text-foreground">{fmt(peak)}</p>
          <p class="text-micro text-muted">{peak_day.strftime("%b %-d")}</p>
        </div>
        <div class="{CARD}">
          <h2 class="text-micro font-semibold uppercase tracking-wider text-muted">All time</h2>
          <p class="mt-1 text-heading font-semibold tabular-nums text-foreground">{fmt(sum(w_alltime))}</p>
        </div>
      </div>

      <!-- ============ CHART CARD ============ -->
      <section class="{CARD} mb-5" aria-label="Views over the last 30 days">
        <div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 class="text-title font-semibold text-foreground">Views · last 30 days</h2>
          <span class="text-micro text-muted"><span class="md:hidden">10 grouped bars · 3 days each</span><span class="hidden md:inline lg:hidden">15 grouped bars · 2 days each</span><span class="hidden lg:inline">30 daily bars</span></span>
        </div>
        {chart}
        <div class="mt-1.5 flex justify-between text-micro text-muted" aria-hidden="true">
          <span>Nov 18</span><span>Dec 17</span>
        </div>

        <details class="mt-4">
          <summary class="inline-flex cursor-pointer items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1.5 text-caption font-semibold text-foreground transition-feedback">View data table</summary>
          <div class="mt-3 max-h-72 overflow-y-auto rounded-control border border-border">
            <table class="w-full text-caption">
              <caption class="sr-only">Daily views, last 30 days</caption>
              <thead>
                <tr class="border-b border-border bg-canvas text-left">
                  <th scope="col" class="px-4 py-2 text-micro font-semibold uppercase tracking-wider text-muted">Date</th>
                  <th scope="col" class="px-4 py-2 text-right text-micro font-semibold uppercase tracking-wider text-muted">Views</th>
                </tr>
              </thead>
              <tbody class="px-4">
{rows}
              </tbody>
            </table>
          </div>
          <p class="mt-2 text-micro text-muted">Peak: {peak_day.strftime("%b %-d")} — {fmt(peak)} views. Keyboard and screen-reader equivalent of the visual chart.</p>
        </details>
      </section>

      <!-- ============ PER-WIDGET COMPARISON ============ -->
      <section aria-label="Views by widget">
        <h2 class="mb-2 text-title font-semibold text-foreground">Views by widget</h2>

        <!-- Desktop/tablet table -->
        <div class="hidden overflow-x-auto rounded-card border border-border bg-surface shadow-card md:block">
          <table class="w-full border-collapse text-left text-body">
            <thead>
              <tr class="border-b border-border">
                <th scope="col" class="px-4 py-2.5 text-micro font-semibold uppercase tracking-wider text-muted">Widget</th>
                <th scope="col" class="px-3 py-2.5 text-right text-micro font-semibold uppercase tracking-wider text-muted">Last 30d</th>
                <th scope="col" class="px-3 py-2.5 text-micro font-semibold uppercase tracking-wider text-muted">Share</th>
                <th scope="col" class="px-3 py-2.5 text-right text-micro font-semibold uppercase tracking-wider text-muted">All time</th>
                <th scope="col" class="px-3 py-2.5"><span class="sr-only">Link</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border">{widget_rows_table}
            </tbody>
          </table>
        </div>

        <!-- Phone stacked rows -->
        <div class="divide-y divide-border rounded-card border border-border bg-surface px-4 shadow-card md:hidden">{widget_rows_mobile}
        </div>

        <div class="mt-3 flex flex-col gap-2">
          <p class="text-micro text-muted">
            Analytics aggregate widgets you can access, including shared widgets — billing usage is owner-scoped,
            so these figures will not reconcile exactly with the Billing page. Informational only:
            Stripe is the billing source of truth.
          </p>
          {note('<strong class="text-primary">Feedback note — honesty of the data:</strong> aggregation is currently client-side '
                'over raw view events (fine at MVP volume). The range state model is designed so a future server-side aggregation '
                'swap changes nothing visually. Zero-view widgets still appear in the table as activation feedback.')}
        </div>
      </section>
"""


analytics_links = [
    ("desktop", "analytics-desktop.html"),
    ("mobile 360px", "analytics-mobile.html"),
    ("index", "index.html"),
]

for mobile, fname, title in [
    (False, "analytics-desktop.html", "Analytics — desktop trend report"),
    (True, "analytics-mobile.html", "Analytics — mobile 360px"),
]:
    body = shell("analytics", "Analytics", analytics_page(mobile_notes=mobile))
    body += "\n\n" + mockup_bar("Analytics:", analytics_links)
    with open(OUT + fname, "w") as f:
        f.write(page(title, body))

print("analytics pages written")

# --------------------------------------------------------------- account ----

account_main = f"""      <!-- Page title -->
      <div class="mb-5">
        <h1 class="text-heading font-semibold text-foreground">Account</h1>
        <p class="mt-0.5 text-body text-muted">Profile and sign-in settings.</p>
      </div>

      <div class="mx-auto flex w-full max-w-2xl flex-col gap-5">

        <!-- Profile -->
        <section class="{CARD}" aria-label="Profile">
          <h2 class="text-title font-semibold text-foreground">Profile</h2>
          <div class="mt-3 flex items-center gap-3">
            <span class="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-body font-bold text-primary-contrast">MR</span>
            <div>
              <p class="text-body font-semibold text-foreground">Maya Rivera</p>
              <p class="text-caption text-muted">maya@riverstonebakery.com · Standard plan</p>
            </div>
          </div>
          <div class="mt-4 max-w-sm">
            <label for="display-name" class="mb-1 block text-caption font-semibold text-foreground">Display name</label>
            <input id="display-name" type="text" value="Maya Rivera"
              class="h-9 w-full rounded-control border border-border bg-canvas px-3 text-body text-foreground transition-feedback focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary">
            <div class="mt-3">
              <button type="button" class="{BTN_SM_PRIMARY}">Save profile</button>
            </div>
          </div>
        </section>

        <!-- Email -->
        <section class="{CARD}" aria-label="Email">
          <h2 class="text-title font-semibold text-foreground">Email</h2>
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <span class="inline-flex items-center rounded-control border border-transparent bg-success px-2 py-0.5 text-micro font-semibold text-success-contrast">✓ Verified</span>
            <span class="text-body text-foreground">maya@riverstonebakery.com</span>
          </div>
          <div class="mt-3">
            <button type="button" class="{BTN_SM_SECONDARY}">Change email</button>
          </div>
          <div class="mt-3">{note('<strong class="text-primary">Feedback note — target slot:</strong> email change is not implemented '
                'in the backend today. Implementation guidance is to <em>hide the control entirely</em> until supported rather than ship '
                'a dead button — it is rendered here only so the layout can be evaluated. Same rule as the hidden Stripe slots in Billing.')}</div>
        </section>

        <!-- Sign-in & security -->
        <section class="{CARD}" aria-label="Sign-in and security">
          <h2 class="text-title font-semibold text-foreground">Sign-in &amp; security</h2>
          <div class="mt-3 flex flex-col divide-y divide-border">
            <div class="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p class="text-body font-semibold text-foreground">Password</p>
                <p class="text-caption text-muted">Last updated unknown</p>
              </div>
              <button type="button" class="{BTN_SM_SECONDARY}">Change password</button>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p class="text-body font-semibold text-foreground">Current session</p>
                <p class="text-caption text-muted">This browser</p>
              </div>
              <button type="button" class="{BTN_SM_SECONDARY}">Sign out</button>
            </div>
          </div>
          <div class="mt-3 flex flex-col gap-2">
            {note('<strong class="text-primary">Feedback note — target slot:</strong> password change from the signed-in account page '
                  'is a target slot (password reset exists via the auth flow, not in-app). Hide until implemented.')}
            {note('<strong class="text-primary">Feedback note — sign out:</strong> sign out is a normal-emphasis secondary action, '
                  '<em>not</em> danger-styled — leaving a session is not destructive.')}
            {note('<strong class="text-primary">Feedback note — no danger zone:</strong> there is deliberately <strong>no account-deletion '
                  'section</strong>. The domain model has no deletion lifecycle; a danger zone will be designed only after lifecycle, billing, '
                  'ownership-transfer, and audit semantics exist. Nothing destructive is invented here.')}
          </div>
        </section>

        <!-- Workspace -->
        <section class="{CARD}" aria-label="Workspace">
          <h2 class="text-title font-semibold text-foreground">Workspace</h2>
          <dl class="mt-3 flex flex-col gap-2.5 text-caption">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <dt class="text-muted">Plan</dt>
              <dd class="flex items-center gap-3"><span class="font-semibold text-foreground">Standard</span> <a href="#" class="font-semibold text-primary underline">Open billing</a></dd>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-3">
              <dt class="text-muted">Usage trends</dt>
              <dd><a href="#" class="font-semibold text-primary underline">Open analytics</a></dd>
            </div>
          </dl>
          <p class="mt-3 text-micro text-muted">Workspace shortcuts matter most on phone, where Billing and Analytics are not in the bottom navigation.</p>
        </section>
      </div>
"""

account_links = [
    ("account", "account.html"),
    ("billing", "billing-healthy.html"),
    ("analytics", "analytics-desktop.html"),
    ("index", "index.html"),
]

body = shell("account", "Account", account_main, bottom_active="account")
body += "\n\n" + mockup_bar("Account:", account_links)
with open(OUT + "account.html", "w") as f:
    f.write(page("Account — profile and sign-in settings", body))

print("account page written")
