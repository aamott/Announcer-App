#!/usr/bin/env python3
"""Generate the approved widget-page mockup family.

The pages share one app shell, one toolbar, and data-driven announcement lists so
role and state variants exercise the same layout rather than copied markup.

Run from the repository root:
    python3 plans/ui-overhaul/mockup/build_widget.py

After generating, rebuild the mockup CSS with the Tailwind CLI as documented in
README.md.
"""

from pathlib import Path
from typing import Mapping, Sequence

OUT = Path(__file__).parent

# ---------------------------------------------------------------------------
# Data: cast, widget content, and preview themes
# ---------------------------------------------------------------------------

USERS = {
    "maya": ("MR", "Maya Rivera", "maya@riverstonebakery.com"),
    "sam": ("SR", "Sam Rivera", "sam@riverstonebakery.com"),
    "ruth": ("RC", "Ruth Calloway", "ruth@gmail.com"),
}

PEOPLE_BAKERY = [
    {"initials": "MR", "tone": "bg-primary/15 text-primary"},
    {"initials": "SR", "tone": "bg-success/20 text-success"},
    {"initials": "RC", "tone": "bg-info/20 text-info"},
]
PEOPLE_CHURCH = [
    {"initials": "MR", "tone": "bg-primary/15 text-primary"},
    {"initials": "RC", "tone": "bg-info/20 text-info"},
]

BAKERY = {
    "name": "Holiday Sale Banner",
    "domain": "riverstonebakery.com",
    "site_url": "https://riverstonebakery.com/holiday",
    "verified_url": "riverstonebakery.com/holiday",
    "summary": "2 showing, 1 scheduled",
    "views": "1,204 views this month",
    "embed": '<script src="https://widgets.announceit.app/embed/b2d84f61.js" async></script>',
    "groups": {
        "Live now": [
            (
                "Holiday sale: 25% off everything",
                "Use code HOLIDAY25 at checkout — sale ends December 24th at midnight.",
                "Updated 2 hours ago by Sam",
                "End now",
            ),
            (
                "Free shipping through December",
                "All orders over $35 ship free until December 31st — no code needed.",
                "Updated 3 days ago",
                "End now",
            ),
        ],
        "Scheduled": [
            (
                "Christmas Eve pre-orders open",
                "Pre-order stollen, panettone, and cookie boxes for Christmas Eve pickup.",
                "Goes live Friday at 8:00 AM",
                "Publish now",
            ),
        ],
        "Drafts": [
            (
                "Extended holiday hours",
                "We're staying open until 9pm on weekdays starting December 15th.",
                "Edited 5 hours ago by Maya",
                "Publish",
            ),
        ],
    },
    "ended": ["Thanksgiving pie pre-orders", "Black Friday: bread bundles", "Pumpkin loaf is back"],
    "preview": {
        "eyebrow": "BAKERY NEWS",
        "page": "#fffaf2",
        "border": "#eadfcd",
        "accent": "#c2410c",
        "eyebrow_color": "#b4441b",
        "item_bg": "#fff1e3",
        "title": "#2b1d12",
        "text": "#6b5847",
    },
}

CHURCH = {
    "name": "Sunday Bulletin Board",
    "domain": "lakesidechapel.org",
    "site_url": "https://lakesidechapel.org/news",
    "verified_url": "lakesidechapel.org/news",
    "summary": "1 showing, 1 scheduled",
    "views": "312 views this month",
    "embed": '<script src="https://widgets.announceit.app/embed/c91ad37e.js" async></script>',
    "groups": {
        "Live now": [
            (
                "Christmas Eve service times",
                "Candlelight services at 4pm and 7pm on December 24th — all are welcome.",
                "Updated 1 day ago by Ruth",
                "End now",
            ),
        ],
        "Scheduled": [
            (
                "Food pantry drive begins Sunday",
                "Bring non-perishable donations to the narthex after both morning services.",
                "Goes live Sunday at 7:00 AM",
                "Publish now",
            ),
        ],
        "Drafts": [
            (
                "Coffee hour sign-ups for January",
                "Two volunteers needed each Sunday — sign-up sheet coming to the fellowship hall.",
                "Edited 4 hours ago by Ruth",
                "Publish",
            ),
        ],
    },
    "ended": ["Advent wreath workshop", "Thanksgiving community dinner"],
    "preview": {
        "eyebrow": "CHURCH BULLETIN",
        "page": "#f8fbff",
        "border": "#dbe7f3",
        "accent": "#316596",
        "eyebrow_color": "#316596",
        "item_bg": "#eaf3fb",
        "title": "#17283a",
        "text": "#52687d",
    },
}

GROUP_TONE = {"Live now": "text-success", "Scheduled": "text-info", "Drafts": "text-muted"}

# ---------------------------------------------------------------------------
# Icons and primitive components
# ---------------------------------------------------------------------------

_SVG = (
    '<svg class="{cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
    'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{p}</svg>'
)
_PATHS = {
    "home": '<path d="M3 11l9-8 9 8"/><path d="M5 9.5V20a1 1 0 001 1h12a1 1 0 001-1V9.5"/>',
    "grid": '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
    "doc": '<path d="M6 2.5h8l4 4v15H6z"/><path d="M14 2.5v4h4"/><path d="M9 12h6M9 15.5h6"/>',
    "chart": '<path d="M3 21h18"/><path d="M7 17v-5M12 17V7M17 17v-8"/>',
    "card": '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/><path d="M6 15h4"/>',
    "user": '<circle cx="12" cy="8" r="4"/><path d="M4.5 21c1.4-4 4.8-5.5 7.5-5.5s6.1 1.5 7.5 5.5"/>',
    "back": '<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>',
    "plus": '<path d="M12 5v14M5 12h14"/>',
    "kebab": '<circle cx="12" cy="5" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.4" fill="currentColor" stroke="none"/>',
    "gear": '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>',
    "brush": '<path d="M18.4 2.6a2 2 0 012.9 2.9L11 15.8 8.2 13z"/><path d="M7 14.5c-2 0-3.5 1.6-3.5 3.5 0 1.4-.8 2.3-1.5 2.5 1 .9 2.6 1.5 4 1.5 2.5 0 4.5-2 4.5-4.5z"/>',
    "share": '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.9-3.4 3.6-5 6.5-5s5.6 1.6 6.5 5"/><path d="M19 8v6M16 11h6"/>',
    "code": '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/>',
    "copy": '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>',
    "eye": '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    "close": '<path d="M6 6l12 12M18 6L6 18"/>',
    "mail": '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    "check": '<path d="M5 12.5l4 4L19 6.5"/>',
}

BTN_PRIMARY = (
    "inline-flex cursor-pointer items-center justify-center gap-2 rounded-card border "
    "border-transparent bg-primary px-4 py-2 text-caption font-semibold text-primary-contrast transition-feedback"
)
BTN_SECONDARY = (
    "inline-flex cursor-pointer items-center justify-center gap-2 rounded-card border "
    "border-border bg-surface px-3 py-2 text-caption font-semibold text-foreground transition-feedback"
)
BTN_SMALL = (
    "inline-flex cursor-pointer items-center justify-center gap-2 rounded-control border "
    "border-border bg-surface px-3 py-1.5 text-micro font-semibold text-foreground transition-feedback"
)
BTN_ICON = (
    "inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-card border "
    "border-border bg-surface text-muted transition-feedback"
)
INPUT = "w-full rounded-control border border-border bg-canvas px-3 py-2 text-body text-foreground"
SELECT = "rounded-control border border-border bg-canvas px-2 py-1.5 text-micro text-foreground"


def icon(name: str, cls: str = "size-4") -> str:
    """Return an inline stroke icon from the small mockup icon set."""
    return _SVG.format(cls=cls, p=_PATHS[name])


def note(label: str, body: str) -> str:
    """Render a dashed design annotation, which is mockup furniture rather than product UI."""
    return (
        '<div class="rounded-card border border-dashed border-primary px-3 py-2 text-micro text-muted">'
        f'<span class="font-semibold text-primary">{label}:</span> {body}</div>'
    )


def avatar(initials: str, tone: str = "bg-primary/15 text-primary", ring: bool = False) -> str:
    """Render an initials avatar, optionally compact and ringed for overlap."""
    size = "size-6 text-[10px] ring-2 ring-surface" if ring else "size-8 text-micro"
    return (
        f'<span class="flex {size} shrink-0 items-center justify-center rounded-full {tone} '
        f'font-semibold">{initials}</span>'
    )


def avatar_stack(people: Sequence[Mapping[str, str]]) -> str:
    """Render overlapping access avatars for the Share affordance."""
    return (
        '<span class="flex -space-x-1.5" aria-hidden="true">'
        + "".join(avatar(p["initials"], p["tone"], ring=True) for p in people)
        + "</span>"
    )


# ---------------------------------------------------------------------------
# App shell and mockup navigation
# ---------------------------------------------------------------------------


def nav_link(label: str, ic: str, active: bool = False) -> str:
    """Render one sidebar navigation link."""
    cls = "bg-primary/10 text-primary" if active else "text-muted"
    return f'<a class="flex items-center gap-3 rounded-control px-3 py-2 text-caption font-semibold {cls}" href="#">{icon(ic, "size-5")}{label}</a>'


def mockup_bar(current: str = "") -> str:
    """Render the required floating navigation for the whole widget mockup family."""
    pages = [
        ("widget.html", "widget"),
        ("widget-member.html", "member"),
        ("widget-restricted.html", "restricted"),
        ("widget-empty.html", "empty"),
        ("widget-settings.html", "settings"),
        ("widget-share.html", "share"),
        ("widget-setup.html", "setup"),
        ("designer-desktop.html", "designer"),
    ]
    links = " · ".join(
        f'<span class="font-semibold text-foreground">{label}</span>' if filename == current
        else f'<a class="text-primary underline" href="{filename}">{label}</a>'
        for filename, label in pages
    )
    return (
        '<nav id="mockup-bar" class="fixed bottom-[72px] right-3 z-50 max-w-44 overflow-x-auto whitespace-nowrap sm:max-w-[calc(100vw-24px)] '
        'rounded-card border border-border bg-surface/90 px-3 py-2 text-micro text-muted opacity-90 shadow-card backdrop-blur md:bottom-4 md:right-4" '
        f'aria-label="Mockup navigation">{links} · <a class="font-semibold text-primary underline" href="index.html">← index</a></nav>'
    )


def shell(
    title: str,
    body: str,
    current: str,
    user: tuple[str, str, str] = USERS["maya"],
    owner: bool = True,
    crumb: str | None = None,
    overlay: str = "",
) -> str:
    """Wrap page content in the shared responsive dashboard shell.

    Args:
        title: Browser title prefix.
        body: Main-column HTML.
        current: Filename highlighted in the mockup toolbar.
        user: `(initials, name, email)` shown in the account chrome.
        owner: Whether workspace Billing navigation is present.
        crumb: Optional breadcrumb HTML replacing the default Widgets link.
        overlay: Optional fixed-layer HTML inserted above the page but below the mockup bar.
    """
    ini, name, email = user
    billing = nav_link("Billing", "card") if owner else ""
    mobile_tabs = "".join(
        f'<a class="flex flex-1 flex-col items-center gap-1 py-2 text-micro font-semibold {"text-primary" if lbl == "Widgets" else "text-muted"}" href="#">{icon(ic, "size-5")}{lbl}</a>'
        for lbl, ic in [("Overview", "home"), ("Widgets", "grid"), ("Content", "doc"), ("Account", "user")]
    )
    if crumb is None:
        crumb = f'<a class="inline-flex items-center gap-1.5 text-caption font-semibold text-muted" href="#">{icon("back")}Widgets</a>'
    bar = mockup_bar(current)
    if overlay:
        # The modal already covers the mobile tab bar, so the mockup-only toolbar can
        # use the lower corner instead of obscuring the bottom sheet's actions.
        bar = bar.replace("bottom-[72px]", "bottom-3")
    return f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title} — AnnounceIt mockup</title>
  <link rel="stylesheet" href="assets/app.css">
</head>
<body class="bg-canvas text-foreground">
  <aside class="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-border bg-surface md:flex">
    <div class="flex h-16 shrink-0 items-center gap-2.5 border-b border-border px-5">
      <span class="flex size-7 items-center justify-center rounded-control bg-primary text-primary-contrast"><svg class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 8h16M4 16h16M8 4v16"/></svg></span>
      <span class="text-body font-semibold text-foreground">AnnounceIt</span>
    </div>
    <nav class="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary">
      <p class="px-3 pb-1.5 text-micro font-semibold uppercase tracking-wide text-muted">Main</p>
      {nav_link("Overview", "home")}{nav_link("Widgets", "grid", True)}{nav_link("Content", "doc")}{nav_link("Analytics", "chart")}
      <p class="px-3 pt-5 pb-1.5 text-micro font-semibold uppercase tracking-wide text-muted">Workspace</p>
      {billing}{nav_link("Account", "user")}
    </nav>
    <div class="flex items-center gap-3 border-t border-border px-5 py-3">
      <span class="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-micro font-semibold text-primary">{ini}</span>
      <div class="min-w-0"><p class="truncate text-caption font-semibold text-foreground">{name}</p><p class="truncate text-micro text-muted">{email}</p></div>
    </div>
  </aside>
  <div class="md:pl-[264px]">
    <header class="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-canvas px-4 md:hidden">
      <span class="flex items-center gap-2"><span class="flex size-6 items-center justify-center rounded-control bg-primary text-primary-contrast"><svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 8h16M4 16h16M8 4v16"/></svg></span><span class="text-body font-semibold text-foreground">AnnounceIt</span></span>
      <span class="flex size-8 items-center justify-center rounded-full bg-primary/15 text-micro font-semibold text-primary">{ini}</span>
    </header>
    <main class="mx-auto w-full max-w-[1180px] px-4 pt-5 pb-28 md:px-8 md:pt-7 md:pb-14">
      {crumb}
{body}
    </main>
  </div>
  <nav class="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-surface md:hidden" aria-label="Mobile primary">{mobile_tabs}</nav>
{overlay}
{bar}
</body>
</html>
'''


# ---------------------------------------------------------------------------
# Widget page building blocks
# ---------------------------------------------------------------------------


def status_sentence(widget: Mapping[str, object], state: str = "live") -> str:
    """Render the plain-language status sentence that replaced badges and stat tiles."""
    name = str(widget["name"])
    domain = str(widget["domain"])
    site_url = str(widget["site_url"])
    domain_link = (
        f'<a class="text-primary underline decoration-primary/40 underline-offset-2" href="{site_url}">{domain}</a>'
    )
    if state == "restricted":
        line = (
            f'<span class="font-semibold text-warning">⚠ Paused</span> on {domain_link}: '
            '<span class="font-semibold text-danger">monthly spending cap reached</span> · '
            '<a class="font-semibold text-primary underline decoration-primary/40 underline-offset-2" href="billing-capped.html">Review cap</a>'
        )
    elif state == "empty":
        line = f'<span class="font-semibold text-success">● Live</span> on {domain_link} · nothing showing yet'
    else:
        line = (
            f'<span class="font-semibold text-success">● Live</span> on {domain_link} · {widget["summary"]} · '
            '<a class="text-primary underline decoration-primary/40 underline-offset-2" href="analytics-desktop.html">'
            f'{widget["views"]}</a>'
        )
    return (
        f'<h1 class="m-0 text-heading font-semibold text-foreground wrap-anywhere">{name}</h1>'
        f'<p class="m-0 mt-1 text-caption text-muted">{line}</p>'
    )


def new_btn(full_mobile: bool = False) -> str:
    """Render the responsive New announcement button."""
    extra = " max-sm:w-full" if full_mobile else ""
    return (
        f'<button type="button" class="{BTN_PRIMARY} whitespace-nowrap{extra}">{icon("plus")}'
        '<span>New<span class="max-sm:hidden"> announcement</span></span></button>'
    )


def owner_toolbar() -> str:
    """Render the owner toolbar with destinations wired to sibling mockups."""
    return (
        f'<a class="{BTN_SECONDARY} pl-1.5" href="widget-share.html" aria-label="Share: Maya, Sam, Ruth have access">{avatar_stack(PEOPLE_BAKERY)}<span class="max-sm:hidden">Share</span></a>'
        f'<a class="{BTN_SECONDARY}" href="designer-desktop.html" aria-label="Customize design">{icon("brush")}<span class="max-sm:hidden">Customize</span></a>'
        f'<a class="{BTN_ICON}" href="widget-settings.html" aria-label="Widget settings">{icon("gear", "size-5")}</a>'
    )


def member_toolbar(people: Sequence[Mapping[str, str]]) -> str:
    """Render the read-only people chip shown instead of owner controls."""
    count = len(people)
    return (
        '<span class="inline-flex items-center gap-2 rounded-card border border-border bg-surface px-2.5 py-1.5" '
        f'title="{count} people have access">{avatar_stack(people)}<span class="text-micro font-semibold text-muted">{count} people</span></span>'
    )


def access_line(owner_name: str, capability: str) -> str:
    """Render the persistent explanation of why a shared widget is visible."""
    return (
        '<p class="m-0 mt-2 inline-flex items-center gap-1.5 rounded-control bg-info/10 px-2 py-1 text-micro font-semibold text-info">'
        f'{owner_name}&rsquo;s widget · you can {capability}</p>'
    )


def announcement_list(widget: Mapping[str, object], can_manage: bool = True) -> str:
    """Render grouped announcement rows from a widget data set.

    Args:
        widget: Widget dictionary containing `groups` and `ended` content.
        can_manage: Whether Edit and contextual publishing verbs are shown.
    """
    groups = widget["groups"]
    assert isinstance(groups, Mapping)
    out: list[str] = []
    for group, items in groups.items():
        assert isinstance(items, Sequence)
        if not items:
            continue
        out.append(
            f'<h3 class="m-0 mt-5 mb-2 flex items-center gap-2 text-micro font-semibold uppercase tracking-wide {GROUP_TONE[group]} first:mt-0">'
            f'{group}<span class="font-normal text-muted normal-case tracking-normal">· {len(items)}</span></h3>'
        )
        out.append('<ul class="m-0 list-none divide-y divide-border rounded-card border border-border bg-surface p-0">')
        for title, body, meta, verb in items:
            if can_manage:
                verb_btn = (
                    f'<button type="button" class="hidden shrink-0 rounded-control border border-border bg-surface px-3 py-1.5 text-micro font-semibold text-foreground sm:inline-flex">{verb}</button>'
                )
                edit_btn = '<button type="button" class="shrink-0 rounded-control border border-border bg-surface px-3 py-1.5 text-micro font-semibold text-foreground">Edit</button>'
                kebab = f'<button type="button" aria-label="More actions for {title}" class="inline-flex size-8 shrink-0 items-center justify-center rounded-control text-muted">{icon("kebab")}</button>'
            else:
                verb_btn = edit_btn = kebab = ""
            out.append(f'''<li class="flex items-center gap-3 px-4 py-3.5">
          <div class="min-w-0 flex-1">
            <p class="m-0 text-caption font-semibold text-foreground">{title}</p>
            <p class="m-0 mt-0.5 truncate text-micro text-muted">{body}</p>
            <p class="m-0 mt-1 text-micro text-muted">{meta}</p>
          </div>
          {verb_btn}
          {edit_btn}
          {kebab}
        </li>''')
        out.append('</ul>')
    ended_items = widget.get("ended", [])
    assert isinstance(ended_items, Sequence)
    if ended_items:
        ended = "".join(f'<li class="py-2 text-micro text-muted">{t} <span class="ml-1">· Republish</span></li>' for t in ended_items)
        out.append(f'''<details class="mt-5 rounded-card border border-border bg-surface px-4 py-2.5">
        <summary class="cursor-pointer text-micro font-semibold uppercase tracking-wide text-muted">Ended · {len(ended_items)}</summary>
        <ul class="m-0 mt-1 list-none divide-y divide-border p-0">{ended}</ul>
      </details>''')
    return "\n".join(out)


def empty_announcements() -> str:
    """Render the calm zero-content state with exactly one creation action."""
    return f'''<div class="rounded-card border border-border bg-surface px-5 py-12 text-center">
      <span class="mx-auto flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">{icon("doc", "size-5")}</span>
      <h3 class="m-0 mt-3 text-title font-semibold text-foreground">Nothing showing yet</h3>
      <p class="m-0 mx-auto mt-1 max-w-copy text-caption text-muted">Publish your first announcement and it will appear on riverstonebakery.com right away.</p>
      <div class="mt-5">{new_btn()}</div>
    </div>'''


def preview_card(widget: Mapping[str, object], mode: str = "live", member: bool = False) -> str:
    """Render the read-only faux widget preview using a small inline-theme snapshot.

    Args:
        widget: Widget dictionary containing live items and preview colors.
        mode: `live`, `restricted`, or `empty`.
        member: Whether the footer explains that design control belongs to the owner.
    """
    theme = widget["preview"]
    assert isinstance(theme, Mapping)
    if mode == "restricted":
        status = '<span class="text-warning">⚠ paused</span>'
        content = (
            f'<div style="border:1px dashed {theme["accent"]};border-radius:6px;padding:10px;text-align:center;">'
            f'<p style="margin:0;font-size:12px;font-weight:600;color:{theme["title"]};">This announcement is temporarily unavailable.</p>'
            f'<p style="margin:3px 0 0;font-size:11px;color:{theme["text"]};">Visitors see the widget’s restricted message.</p></div>'
        )
    elif mode == "empty":
        status = '<span class="text-success">● live</span>'
        content = (
            f'<div style="border:1px dashed {theme["border"]};border-radius:6px;padding:12px;text-align:center;">'
            f'<p style="margin:0;font-size:12px;font-weight:600;color:{theme["title"]};">No announcements right now</p>'
            f'<p style="margin:3px 0 0;font-size:11px;color:{theme["text"]};">Check back soon for updates.</p></div>'
        )
    else:
        status = '<span class="text-success">● live</span>'
        groups = widget["groups"]
        assert isinstance(groups, Mapping)
        live_items = list(groups.get("Live now", []))[:2]
        rendered_items = []
        for index, item in enumerate(live_items):
            bottom = "margin-bottom:6px;" if index < len(live_items) - 1 else ""
            rendered_items.append(
                f'<div style="border-left:3px solid {theme["accent"]};background:{theme["item_bg"]};border-radius:6px;padding:8px 9px;{bottom}">'
                f'<p style="margin:0;font-size:12px;font-weight:600;color:{theme["title"]};">{item[0]}</p>'
                f'<p style="margin:2px 0 0;font-size:11px;color:{theme["text"]};">{item[1].split(" — ")[0]}…</p></div>'
            )
        content = "".join(rendered_items)
    if member:
        link = f'<span class="mt-2.5 inline-flex items-center gap-1 text-micro font-semibold text-muted">{icon("eye", "size-3.5")}Preview only — Maya controls the design</span>'
    else:
        link = f'<a class="mt-2.5 inline-flex items-center gap-1 text-micro font-semibold text-primary" href="designer-desktop.html">{icon("brush", "size-3.5")}Customize design</a>'
    return f'''<div class="rounded-card border border-border bg-surface p-3">
      <p class="m-0 mb-2 flex items-center justify-between text-micro font-semibold text-muted"><span>On your site now</span>{status}</p>
      <div aria-hidden="true" style="background:{theme["page"]};border:1px solid {theme["border"]};border-radius:8px;padding:12px;font-family:system-ui,sans-serif;">
        <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:.06em;color:{theme["eyebrow_color"]};">{theme["eyebrow"]}</p>
        {content}
      </div>
      {link}
    </div>'''


def widget_body(
    widget: Mapping[str, object],
    *,
    state: str = "live",
    member: bool = False,
    people: Sequence[Mapping[str, str]] = PEOPLE_BAKERY,
    owner_name: str = "Maya Rivera",
    capability: str = "manage announcements",
    notes: Sequence[str] = (),
    welcome: str = "",
) -> str:
    """Compose the approved toolbar-layout widget page for any role or content state."""
    if member:
        toolbar = member_toolbar(people)
        access = access_line(owner_name, capability)
    else:
        toolbar = owner_toolbar()
        access = ""

    if state == "empty":
        list_html = empty_announcements()
        heading_action = ""
    else:
        list_html = announcement_list(widget, can_manage=True)
        heading_action = new_btn(full_mobile=False)

    notes_html = "".join(notes)
    body = f'''
      <div class="mt-3 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div class="min-w-0">{status_sentence(widget, state)}{access}</div>
        <div class="flex items-center gap-2">{toolbar}</div>
      </div>
      <div class="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section class="min-w-0" aria-label="Announcements">
          {welcome}
          <div class="mb-4 flex items-center justify-between gap-3">
            <h2 class="m-0 text-title font-semibold text-foreground">Announcements</h2>
            {heading_action}
          </div>
          {list_html}
        </section>
        <div class="space-y-3 lg:sticky lg:top-7 lg:self-start">
          {preview_card(widget, mode=state, member=member)}
          {notes_html}
        </div>
      </div>'''
    return body


# ---------------------------------------------------------------------------
# Widget pages: owner, collaborator, restricted, empty, and invitation landing
# ---------------------------------------------------------------------------


def page_widget() -> str:
    """Build the canonical live owner page."""
    notes = [
        note(
            "Decided structure",
            'Overview → the status line plus this preview · Content → the page body · Design → <a class="text-primary underline" href="designer-desktop.html">Customize</a> · Settings → <a class="text-primary underline" href="widget-settings.html">the gear page</a>. People and invitations → <a class="text-primary underline" href="widget-share.html">Share</a>.',
        ),
        note(
            "Same page, other states",
            'See <a class="text-primary underline" href="widget-member.html">member</a>, <a class="text-primary underline" href="widget-restricted.html">restricted</a>, and <a class="text-primary underline" href="widget-empty.html">empty</a>. The shell does not rearrange; only permissions and the status sentence change.',
        ),
    ]
    return shell("Holiday Sale Banner", widget_body(BAKERY, notes=notes), "widget.html")


def page_member() -> str:
    """Build Sam's announcement-manager view of the bakery widget."""
    notes = [
        note(
            "Hide, never disable",
            'Sam (“Can manage announcements”) gets no Customize button and no gear — they are <strong>absent</strong>, not greyed out. The people stack stays visible as a read-only “3 people” chip, and the access line explains whose widget this is.',
        ),
        note(
            "Editor and viewer",
            'Editor (“Can edit widget”) sees Customize plus a limited gear for General/Install; Share remains a read-only faces chip and lifecycle controls are absent. Viewer (“Can view only”) keeps Sam’s chrome but New, Edit, and the row verbs disappear.',
        ),
    ]
    body = widget_body(
        BAKERY,
        member=True,
        people=PEOPLE_BAKERY,
        owner_name="Maya Rivera",
        capability="manage announcements",
        notes=notes,
    )
    return shell(
        "Holiday Sale Banner — collaborator",
        body,
        "widget-member.html",
        user=USERS["sam"],
        owner=False,
    )


def page_restricted() -> str:
    """Build the spending-cap state without adding a separate banner."""
    notes = [
        note(
            "Restricted state",
            'Only the status sentence and the visitor preview change: the sentence <strong>is</strong> the banner, so there is no second warning strip. Editing stays available because new content will render when the cap resets or is raised.',
        )
    ]
    return shell(
        "Holiday Sale Banner — paused",
        widget_body(BAKERY, state="restricted", notes=notes),
        "widget-restricted.html",
    )


def page_empty() -> str:
    """Build the live zero-announcement state."""
    notes = [
        note(
            "Empty state",
            'No group headings render when there is nothing to group. The list body carries the single New announcement action rather than duplicating it beside the heading.',
        )
    ]
    return shell(
        "Holiday Sale Banner — empty",
        widget_body(BAKERY, state="empty", notes=notes),
        "widget-empty.html",
    )


def welcome_banner() -> str:
    """Render Ruth's dismissible-looking first-visit welcome message."""
    return f'''<div class="mb-5 rounded-card border border-primary/40 bg-primary/5 p-4" role="status">
        <div class="flex items-start gap-3">
          <span class="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">{icon("share", "size-5")}</span>
          <div class="min-w-0 flex-1">
            <p class="m-0 text-body font-semibold text-foreground">Welcome to the team, Ruth!</p>
            <p class="m-0 mt-1 text-caption text-muted">You can create, edit, and publish announcements on Lakeside Chapel’s <strong class="text-foreground">Sunday Bulletin Board</strong>. Maya Rivera manages the design and settings, so you can focus on the words.</p>
          </div>
          <button type="button" aria-label="Dismiss welcome message" class="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-control text-muted">{icon("close")}</button>
        </div>
      </div>'''


def page_invite_accepted() -> str:
    """Build the post-acceptance landing using the same member-page data path."""
    notes = [
        note(
            "Invitation landing",
            'Ruth lands directly on the shared widget after accepting — never on owner onboarding. This page uses the same member layout and the same data-driven list renderer as the bakery pages; only the widget data set and signed-in user changed.',
        )
    ]
    body = widget_body(
        CHURCH,
        member=True,
        people=PEOPLE_CHURCH,
        owner_name="Maya Rivera",
        capability="manage announcements",
        notes=notes,
        welcome=welcome_banner(),
    )
    return shell(
        "Sunday Bulletin Board — welcome",
        body,
        "",
        user=USERS["ruth"],
        owner=False,
    )


# ---------------------------------------------------------------------------
# Settings page
# ---------------------------------------------------------------------------


def field(label: str, control: str, help_text: str = "", field_id: str = "") -> str:
    """Render a consistently spaced settings field."""
    label_html = f'<label class="block text-caption font-semibold text-foreground" for="{field_id}">{label}</label>' if field_id else f'<p class="m-0 text-caption font-semibold text-foreground">{label}</p>'
    help_html = f'<p class="m-0 mt-1 text-micro text-muted">{help_text}</p>' if help_text else ""
    return f'<div class="mt-4 first:mt-0">{label_html}<div class="mt-1.5">{control}</div>{help_html}</div>'


def settings_general() -> str:
    """Render the General settings card."""
    name_control = f'<div class="flex flex-col gap-2 sm:flex-row"><input id="wname" type="text" value="Holiday Sale Banner" class="{INPUT} min-w-0 flex-1"><button type="button" class="{BTN_PRIMARY} sm:self-stretch">Save name</button></div>'
    count_control = '<div class="flex flex-col gap-2 rounded-control border border-border bg-canvas px-3 py-2 text-body text-foreground sm:flex-row sm:items-center"><span><strong class="font-semibold">Include up to 10</strong> · <strong class="font-semibold">Visible at once 3</strong></span><a href="designer-desktop.html" class="text-caption font-semibold text-primary underline underline-offset-2 sm:ml-auto">Change in Designer</a></div>'
    domain_control = f'<input id="domains" type="text" value="riverstonebakery.com" class="{INPUT}">'
    restricted_control = '<textarea id="restricted-message" rows="2" class="w-full rounded-control border border-border bg-canvas px-3 py-2 text-body text-foreground">This announcement is temporarily unavailable.</textarea>'
    return f'''<section class="rounded-card border border-border bg-surface p-4 shadow-card md:p-5" aria-label="General">
        <h2 class="m-0 text-title font-semibold text-foreground">General</h2>
        {field("Widget name", name_control, field_id="wname")}
        {field("Item count", count_control, "Item count is owned by the Designer because it is inseparable from layout. Settings keeps this read-only summary and deep link.")}
        {field("Allowed websites", domain_control, "The embed renders only on approved domains. Separate multiple domains with commas.", "domains")}
        {field("Restricted message", restricted_control, "Shown to visitors if usage is paused at the spending cap.", "restricted-message")}
        <div class="mt-4">{note("Domain lock", "The allow-list is what stops a copied embed on someone else’s site from consuming the owner’s view allowance.")}</div>
      </section>'''


def settings_install() -> str:
    """Render the Install settings card with verification and recovery paths."""
    embed = str(BAKERY["embed"]).replace("<", "&lt;").replace(">", "&gt;")
    return f'''<section class="rounded-card border border-border bg-surface p-4 shadow-card md:p-5" aria-label="Install">
        <h2 class="m-0 text-title font-semibold text-foreground">Install</h2>
        <p class="m-0 mt-2 flex flex-wrap items-center gap-1.5 text-caption text-muted"><span class="inline-flex size-5 items-center justify-center rounded-full bg-success/15 text-success">{icon("check", "size-3.5")}</span><span><strong class="text-foreground">Verified on riverstonebakery.com/holiday</strong> · last seen 3 min ago</span></p>
        <label class="mt-4 block text-caption font-semibold text-foreground" for="embed-code">Embed code</label>
        <div class="mt-1.5 flex flex-col gap-2 sm:flex-row">
          <code id="embed-code" class="min-w-0 flex-1 truncate rounded-control border border-border bg-canvas px-3 py-2 font-mono text-micro text-foreground">{embed}</code>
          <button type="button" class="{BTN_SECONDARY}">{icon("copy")}Copy</button>
        </div>
        <div class="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <button type="button" class="{BTN_SECONDARY}">{icon("mail")}Email instructions to a developer</button>
          <a class="inline-flex items-center text-caption font-semibold text-primary underline decoration-primary/40 underline-offset-2 sm:py-2" href="widget-setup.html">Restart guided setup</a>
        </div>
      </section>'''


def settings_people() -> str:
    """Render the intentionally small pointer from Settings to Share."""
    return f'''<section class="rounded-card border border-border bg-surface p-4 shadow-card md:p-5" aria-label="People">
        <h2 class="m-0 text-title font-semibold text-foreground">People</h2>
        <p class="m-0 mt-2 text-caption text-muted">People and invitations live in <a class="font-semibold text-primary underline decoration-primary/40 underline-offset-2" href="widget-share.html">Share</a>.</p>
        <div class="mt-3">{note("Why not here", "Sharing is frequent and social, not rare configuration. The header faces make access visible without a click, so Settings only keeps a signpost.")}</div>
      </section>'''


def lifecycle_action(title: str, copy: str, action: str, danger: bool = False, protected_action: bool = False) -> str:
    """Render one lifecycle row with consequence copy beside its action."""
    tone = "border-danger" if danger or protected_action else "border-border"
    button_cls = (
        "inline-flex cursor-pointer items-center justify-center gap-2 rounded-control border border-transparent bg-danger px-3 py-1.5 text-micro font-semibold text-danger-contrast"
        if danger
        else "inline-flex cursor-pointer items-center justify-center gap-2 rounded-control border border-danger bg-surface px-3 py-1.5 text-micro font-semibold text-danger"
        if protected_action
        else BTN_SMALL
    )
    return f'''<div class="flex flex-col gap-3 border-t {tone} py-4 first:border-t-0 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
          <div class="min-w-0 max-w-copy"><p class="m-0 text-caption font-semibold text-foreground">{title}</p><p class="m-0 mt-1 text-micro text-muted">{copy}</p></div>
          <button type="button" class="{button_cls} w-fit shrink-0">{action}</button>
        </div>'''


def settings_lifecycle() -> str:
    """Render lifecycle and protected destructive actions in one card."""
    return f'''<section class="rounded-card border border-border bg-surface p-4 shadow-card md:p-5" aria-label="Lifecycle and danger">
        <h2 class="m-0 text-title font-semibold text-foreground">Lifecycle &amp; danger</h2>
        <div class="mt-4">
          {lifecycle_action("Unpublish", "Takes the widget off your site but keeps every announcement, setting, and collaborator. Publish it again any time.", "Unpublish")}
          {lifecycle_action("Archive", "Hides the widget from the dashboard without deleting content or settings. Restore it from the archived widgets list.", "Archive")}
          {lifecycle_action("Transfer ownership", "Gives full control to an existing member after confirmation. You become “Can edit widget”; billing stays on your account.", "Transfer ownership…", protected_action=True)}
          {lifecycle_action("Delete", "Stops the embed and hides the widget immediately. Content history is preserved, but restoring a deleted widget requires support.", "Delete widget…", danger=True)}
        </div>
      </section>'''


def page_settings() -> str:
    """Build the gear destination as stacked cards rather than tabs."""
    crumb = '<a class="inline-flex items-center gap-1.5 text-caption font-semibold text-muted" href="widget.html">← Holiday Sale Banner</a>'
    body = f'''
      <div class="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div><h1 class="m-0 text-heading font-semibold text-foreground">Settings</h1><p class="m-0 mt-1 text-caption text-muted">Rarely changed configuration for Holiday Sale Banner.</p></div>
      </div>
      <div class="mt-6 max-w-[760px] space-y-5">
        {settings_general()}
        {settings_install()}
        {settings_people()}
        {settings_lifecycle()}
      </div>'''
    return shell("Holiday Sale Banner — settings", body, "widget-settings.html", crumb=crumb)


# ---------------------------------------------------------------------------
# Share dialog page
# ---------------------------------------------------------------------------


def role_select(selected: str, label: str, classes: str | None = None) -> str:
    """Render a plain-language role selector with one option selected."""
    roles = ["Can manage announcements", "Can edit widget", "Can view only"]
    options = "".join(
        f'<option{" selected" if role == selected else ""}>{role}</option>' for role in roles
    )
    cls = classes or f"{SELECT} max-w-full"
    return f'<select class="{cls}" aria-label="{label}">{options}</select>'


def share_person(initials: str, tone: str, name: str, email: str, role: str) -> str:
    """Render an accepted member row in the Share dialog."""
    return f'''<li class="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
            {avatar(initials, tone)}
            <div class="min-w-0 flex-1 basis-40"><p class="m-0 truncate text-caption font-semibold text-foreground">{name}</p><p class="m-0 truncate text-micro text-muted">{email}</p></div>
            {role_select(role, f"Change role for {name}")}
          </li>'''


def share_dialog() -> str:
    """Render the complete Share dialog contents and recipient-bound-link annotation."""
    return f'''<div role="dialog" aria-modal="true" aria-labelledby="share-title" class="max-h-[92vh] w-full overflow-y-auto rounded-t-card border border-border bg-surface shadow-card sm:max-w-xl sm:rounded-card">
        <div class="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
          <div class="min-w-0"><h1 id="share-title" class="m-0 text-title font-semibold text-foreground">Share Holiday Sale Banner</h1><p class="m-0 mt-1 text-caption text-muted">People can work only on this widget — not your other widgets or billing.</p></div>
          <a href="widget.html" aria-label="Close" class="inline-flex size-8 shrink-0 items-center justify-center rounded-control text-muted">{icon("close")}</a>
        </div>
        <div class="px-5 py-4">
          <div class="grid gap-2 sm:grid-cols-[minmax(0,1fr)_220px_auto]">
            <label class="min-w-0"><span class="sr-only">Email address</span><input type="email" placeholder="teammate@example.com" class="{INPUT}"></label>
            <label class="min-w-0"><span class="sr-only">Role</span>{role_select("Can manage announcements", "Invitation role", "w-full rounded-control border border-border bg-canvas px-3 py-2 text-caption text-foreground")}</label>
            <button type="button" class="{BTN_PRIMARY}">Invite</button>
          </div>
          <p class="m-0 mt-1.5 text-micro text-muted">They’ll receive a recipient-bound invitation link that expires in 30 days.</p>

          <h2 class="m-0 mt-5 text-caption font-semibold text-foreground">People with access</h2>
          <ul class="m-0 mt-1 list-none divide-y divide-border p-0">
            <li class="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              {avatar("MR", "bg-primary/15 text-primary")}
              <div class="min-w-0 flex-1 basis-40"><p class="m-0 truncate text-caption font-semibold text-foreground">Maya Rivera (you)</p><p class="m-0 truncate text-micro text-muted">maya@riverstonebakery.com</p></div>
              <span class="inline-flex w-fit items-center rounded-control border border-primary px-2 py-0.5 text-micro font-semibold text-primary">Owner</span>
            </li>
            {share_person("SR", "bg-success/20 text-success", "Sam Rivera", "sam@riverstonebakery.com", "Can manage announcements")}
            {share_person("RC", "bg-info/20 text-info", "Ruth Calloway", "ruth@gmail.com", "Can view only")}
            <li class="py-3">
              <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
                <span class="flex size-8 shrink-0 items-center justify-center rounded-full border border-dashed border-muted text-micro font-semibold text-muted">J</span>
                <div class="min-w-0 flex-1 basis-40"><p class="m-0 truncate text-caption font-semibold text-foreground">jo@example.com</p><p class="m-0 text-micro text-muted">Invited 4 days ago · expires in 26 days</p></div>
                <span class="inline-flex w-fit items-center rounded-control border border-transparent bg-warning px-2 py-0.5 text-micro font-semibold text-warning-contrast">Pending</span>
              </div>
              <div class="mt-2 flex flex-wrap items-center gap-2 pl-11">
                <button type="button" class="{BTN_SMALL}">Resend</button>
                <button type="button" class="{BTN_SMALL}">{icon("copy", "size-3.5")}Copy invite link</button>
                <button type="button" class="inline-flex cursor-pointer items-center justify-center rounded-control border border-border bg-surface px-3 py-1.5 text-micro font-semibold text-danger">Cancel</button>
              </div>
            </li>
          </ul>
          <div class="mt-3">{note("Invite links", "Copy invite link copies the same recipient-bound, single-use invitation — a delivery fallback for text or WhatsApp, never open link-sharing.")}</div>
        </div>
        <div class="flex flex-col gap-2 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p class="m-0 text-micro text-muted">3 of 5 collaborator seats used · pending invites count</p>
          <p class="m-0 text-micro text-muted">Transfer ownership lives in <a class="font-semibold text-primary underline decoration-primary/40 underline-offset-2" href="widget-settings.html">Settings</a></p>
        </div>
      </div>'''


def page_share() -> str:
    """Build the owner page with the Share dialog statically open over it."""
    background = widget_body(BAKERY, notes=[])
    overlay = f'''
  <div class="fixed inset-0 z-40 overflow-y-auto bg-overlay/60">
    <div class="flex min-h-full items-end justify-center sm:items-center sm:p-6">
      {share_dialog()}
    </div>
  </div>'''
    return shell("Share Holiday Sale Banner", background, "widget-share.html", overlay=overlay)


# ---------------------------------------------------------------------------
# Write output
# ---------------------------------------------------------------------------


def main() -> None:
    """Generate every static HTML page in the approved widget family."""
    pages = {
        "widget.html": page_widget(),
        "widget-member.html": page_member(),
        "widget-restricted.html": page_restricted(),
        "widget-empty.html": page_empty(),
        "widget-settings.html": page_settings(),
        "widget-share.html": page_share(),
        "invite-accepted-landing.html": page_invite_accepted(),
    }
    for filename, html in pages.items():
        (OUT / filename).write_text(html, encoding="utf-8")
        print(f"wrote {filename} ({len(html)} bytes)")


if __name__ == "__main__":
    main()
