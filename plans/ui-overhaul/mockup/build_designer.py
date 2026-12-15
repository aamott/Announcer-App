#!/usr/bin/env python3
"""Generates the widget-designer mockup pages (surface: dedicated designer route).

Shared fragments (widget preview render, theme gallery thumbs, token controls,
header, stage chrome) are built once here so the four variant pages cannot drift
apart. Run from anywhere:  python3 plans/ui-overhaul/mockup/build_designer.py
"""
import html as html_mod
from pathlib import Path

OUT = Path(__file__).resolve().parent

# ---------------------------------------------------------------------------
# Real data: themes straight from packages/widget-renderer/src/index.ts
# ---------------------------------------------------------------------------
SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
THEMES = [
    dict(id='default', label='Default', description='Clean, neutral cards on a light surface.',
         tokens=dict(bg='#ffffff', text='#1b1f24', accent='#3b5bdb', border='#e2e5ea',
                     radius='8px', gap='12px', pad='16px', font='15px', title='18px')),
    dict(id='minimal', label='Minimal', description='Borderless, typographic, no rounded corners.',
         tokens=dict(bg='#ffffff', text='#111418', accent='#111418', border='transparent',
                     radius='0px', gap='20px', pad='0px', font='15px', title='17px')),
    dict(id='midnight', label='Midnight', description='High-contrast dark theme.',
         tokens=dict(bg='#14171c', text='#eef1f5', accent='#5c7cfa', border='#2b313b',
                     radius='10px', gap='12px', pad='16px', font='15px', title='18px')),
    dict(id='card', label='Card', description='Elevated cards with generous padding.',
         tokens=dict(bg='#f7f8fa', text='#1b1f24', accent='#2f9e44', border='#d0d5dd',
                     radius='14px', gap='16px', pad='20px', font='15px', title='19px')),
]

# Draft state depicted: midnight theme, TWO token overrides mid-edit:
#   accentColor #5c7cfa -> #fa5252 (holiday red), cornerRadius 10px -> 4px
DRAFT = dict(bg='#14171c', text='#eef1f5', accent='#fa5252', border='#2b313b',
             radius='4px', gap='12px', pad='16px', font='15px', title='18px')

# Shared retail announcement set (consistent with widget-detail mockups).
ANNOUNCEMENTS = [
    ('Holiday sale: 25% off everything',
     'Use code HOLIDAY25 at checkout — sale ends December 24th at midnight.'),
    ('Extended holiday hours',
     'We’re open 8am–10pm daily through Christmas Eve, and 8am–4pm on December 24th.'),
    ('Free shipping through December',
     'All orders over $35 ship free until December 31st. No code needed.'),
]

esc = html_mod.escape


# ---------------------------------------------------------------------------
# Widget preview — mirrors buildAnnouncementFeedMarkup + BASE_LAYOUT_CSS with
# inline styles, exactly like the sandboxed iframe would render.
# ---------------------------------------------------------------------------
def widget_markup(tokens, h3_extra=''):
    articles = ''
    for i, (title, body) in enumerate(ANNOUNCEMENTS):
        articles += (
            f'<article aria-posinset="{i + 1}" aria-setsize="3" style="border:1px solid {tokens["border"]};'
            f'border-radius:{tokens["radius"]};padding:{tokens["pad"]};background:{tokens["bg"]};">'
            f'<h3 style="margin:0 0 6px;font-size:{tokens["title"]};line-height:1.3;color:{tokens["accent"]};{h3_extra}">{esc(title)}</h3>'
            f'<p style="margin:0;line-height:1.5;">{esc(body)}</p></article>'
        )
    return (
        f'<section class="announceit-widget" role="region" aria-label="Announcements" '
        f'style="background:{tokens["bg"]};color:{tokens["text"]};font-family:{SANS};'
        f'font-size:{tokens["font"]};padding:16px;">'
        f'<div role="feed" aria-label="Announcements" style="display:flex;flex-direction:column;gap:{tokens["gap"]};">'
        f'{articles}</div></section>'
    )


def preview_frame(tokens, width=960, h3_extra=''):
    """The device-width frame as it sits inside the page-context surround."""
    return (
        f'<div class="shrink-0" style="width:{width}px;max-width:none;" data-device-frame>'
        f'{widget_markup(tokens, h3_extra)}</div>'
    )


def bakery_site_page(tokens, dark=False, h3_extra=''):
    """Simulated riverstonebakery.com page with the widget embedded in place.

    The site itself intentionally uses fixed literal colors: it represents the
    customer's website, not the dashboard and not dashboard dark mode.
    """
    if dark:
        page_bg, page_text = '#171a20', '#f0e9de'
        muted, card_bg, card_border = '#a79b8d', '#20242c', '#343a45'
        hero_art = 'linear-gradient(135deg,#6b4428,#9b6838 55%,#42543f)'
        widget_shell_bg, widget_shell_border = '#20242c', '#3a3330'
    else:
        page_bg, page_text = '#fbf4e8', '#342820'
        muted, card_bg, card_border = '#756352', '#fffaf3', '#ead8c4'
        hero_art = 'linear-gradient(135deg,#e0a24d,#f4d7a1 55%,#9fbf9a)'
        widget_shell_bg, widget_shell_border = '#fffaf3', '#ead8c4'

    widget = widget_markup(tokens, h3_extra)
    return f'''
      <div class="h-[560px] overflow-hidden" style="background:{page_bg};color:{page_text};font-family:{SANS};">
        <nav class="mx-auto flex max-w-[880px] items-center gap-5 px-5 py-4" aria-label="Simulated bakery navigation">
          <span style="font-size:18px;font-weight:850;letter-spacing:-0.02em;">Riverstone Bakery</span>
          <span class="ml-auto hidden text-[13px] font-semibold opacity-70 sm:inline">Menu</span>
          <span class="hidden text-[13px] font-semibold opacity-70 sm:inline">Order ahead</span>
          <span class="hidden text-[13px] font-semibold opacity-70 sm:inline">Visit</span>
        </nav>
        <div class="mx-auto max-w-[880px] px-5">
          <div class="grid gap-6 py-3 md:grid-cols-[1.05fr_0.95fr] md:items-center">
            <div>
              <p style="margin:0;font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#b66a2c;">Fresh from the oven</p>
              <p style="margin:8px 0 0;font-size:30px;line-height:1.08;font-weight:800;letter-spacing:-0.04em;">Bread, pastries, and cakes made every morning.</p>
              <p style="margin:10px 0 0;max-width:34em;font-size:14px;line-height:1.55;color:{muted};">Order before noon for same-day pickup at our neighborhood bakery on Riverstone Avenue.</p>
            </div>
            <div style="height:128px;border-radius:18px;background:{hero_art};box-shadow:inset 0 0 0 1px rgb(0 0 0 / 8%);"></div>
          </div>

          <section class="relative mx-auto mt-4 max-w-[560px]" aria-label="Simulated Holiday Sale Banner embed">
            <span class="absolute -top-3 right-3 z-[1] rounded-full border border-primary bg-surface px-2 py-0.5 text-micro font-semibold text-primary shadow-card">selected</span>
            <div style="border:1px solid {widget_shell_border};border-radius:12px;background:{widget_shell_bg};padding:10px;box-shadow:0 8px 24px rgb(78 47 20 / 9%);">
              {widget}
            </div>
          </section>

          <div class="mt-5 grid gap-3 pb-8 sm:grid-cols-3">
            <div style="border-radius:14px;background:{card_bg};padding:12px;border:1px solid {card_border};">
              <div style="height:44px;border-radius:10px;background:#d99a4e;"></div>
              <p style="margin:8px 0 0;font-size:13px;font-weight:800;">Morning buns</p>
              <p style="margin:3px 0 0;font-size:12px;color:{muted};">$4.25 · until sold out</p>
            </div>
            <div style="border-radius:14px;background:{card_bg};padding:12px;border:1px solid {card_border};">
              <div style="height:44px;border-radius:10px;background:#a8bf91;"></div>
              <p style="margin:8px 0 0;font-size:13px;font-weight:800;">Seeded sourdough</p>
              <p style="margin:3px 0 0;font-size:12px;color:{muted};">$8 · sliced on request</p>
            </div>
            <div style="border-radius:14px;background:{card_bg};padding:12px;border:1px solid {card_border};">
              <div style="height:44px;border-radius:10px;background:#c77979;"></div>
              <p style="margin:8px 0 0;font-size:13px;font-weight:800;">Cranberry tart</p>
              <p style="margin:3px 0 0;font-size:12px;color:{muted};">$6 · December special</p>
            </div>
          </div>
        </div>
      </div>'''


def site_canvas(tokens, context='owner', width=960, h3_extra=''):
    """Faux browser frame containing the owner's site and embedded widget."""
    dark = context == 'dark'
    return f'''
      <div class="shrink-0" style="width:{width}px;max-width:none;" data-device-frame>
        <div class="overflow-hidden rounded-card border border-border bg-surface shadow-card">
          <div class="border-b border-border bg-surface px-3 py-2">
            <div class="flex min-w-0 items-center gap-2">
              <span class="flex shrink-0 items-center gap-1.5" aria-hidden="true">
                <span class="size-2.5 rounded-full bg-danger"></span>
                <span class="size-2.5 rounded-full bg-warning"></span>
                <span class="size-2.5 rounded-full bg-success"></span>
              </span>
              <span class="hidden h-7 shrink-0 items-center rounded-t-control border border-b-0 border-border bg-canvas px-3 text-micro font-semibold text-foreground md:flex">Riverstone Bakery</span>
              <div class="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-full border border-border bg-canvas px-3 text-micro text-muted">
                <svg class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 018 0v3"/></svg>
                <span class="truncate">riverstonebakery.com</span>
              </div>
            </div>
          </div>
          {bakery_site_page(tokens, dark=dark, h3_extra=h3_extra)}
        </div>
      </div>'''


# ---------------------------------------------------------------------------
# Theme gallery thumbs — pure-CSS miniatures using each theme's real tokens.
# ---------------------------------------------------------------------------
def theme_thumb(theme, selected):
    t = theme['tokens']
    ring = 'border-primary' if selected else 'border-border'
    badge = ''
    if selected:
        badge = (
            '<span class="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center '
            'rounded-full bg-primary text-micro font-bold text-primary-contrast shadow-card" '
            'aria-hidden="true">✓</span>'
        )
    check_state = ' aria-checked="true"' if selected else ' aria-checked="false"'
    border_style = '' if t['border'] == 'transparent' else f'border:1px solid {t["border"]};'
    article = (
        f'<div style="{border_style}border-radius:{min_radius(t["radius"])};padding:5px 6px;background:{t["bg"]};">'
        f'<div style="font-size:8px;font-weight:700;line-height:1.2;color:{t["accent"]};">Holiday sale</div>'
        f'<div style="margin-top:4px;height:3px;width:92%;border-radius:2px;background:{t["text"]};opacity:0.35;"></div>'
        f'<div style="margin-top:3px;height:3px;width:64%;border-radius:2px;background:{t["text"]};opacity:0.35;"></div>'
        f'</div>'
    )
    mini = (
        f'<div class="h-full w-full" style="background:{t["bg"]};border-radius:4px;padding:7px;'
        f'font-family:{SANS};">{article}</div>'
    )
    return (
        f'<button type="button" role="radio"{check_state} aria-label="{theme["label"]} theme — {theme["description"]}" '
        f'class="relative w-[148px] shrink-0 snap-start rounded-card border-2 {ring} bg-canvas p-1 text-left '
        f'transition-feedback hover:border-primary lg:w-auto">{badge}'
        f'<span class="pointer-events-none block h-[74px] overflow-hidden rounded-control">{mini}</span>'
        f'<span class="mt-1 block px-0.5 text-caption font-semibold text-foreground">{theme["label"]}</span>'
        f'<span class="block truncate px-0.5 pb-0.5 text-micro text-muted">{theme["description"]}</span>'
        f'</button>'
    )


def min_radius(radius):
    """Scale big theme radii down for the miniature so the metaphor reads."""
    return '6px' if int(radius.replace('px', '')) > 8 else radius


# ---------------------------------------------------------------------------
# Token controls
# ---------------------------------------------------------------------------
def color_row(label, value, overridden=False):
    dot = '<span class="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-primary align-middle" title="Customized — overrides the theme default" aria-hidden="true"></span>' if overridden else ''
    reset = (
        '<button type="button" class="flex h-7 w-7 items-center justify-center rounded-control text-caption '
        'text-muted transition-feedback hover:bg-canvas hover:text-danger" '
        f'title="Reset {label} to theme default" aria-label="Reset {label} to theme default">✕</button>'
    ) if overridden else '<span class="h-7 w-7" aria-hidden="true"></span>'
    swatch_style = f'background:{value};'
    return (
        '<div class="flex items-center gap-2 py-1.5">'
        f'<span class="w-[86px] shrink-0 text-caption text-foreground">{label}{dot}</span>'
        f'<button type="button" class="h-8 w-8 shrink-0 rounded-control border border-border shadow-card" '
        f'style="{swatch_style}" title="Open color picker" aria-label="Pick {label} color"></button>'
        f'<input type="text" value="{value}" spellcheck="false" '
        f'class="h-8 w-[86px] rounded-control border border-border bg-canvas px-2 font-mono text-micro text-foreground '
        f'transition-feedback focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary" '
        f'aria-label="{label} hex value">'
        f'{reset}</div>'
    )


def radius_control():
    return (
        '<div class="py-1.5">'
        '<div class="flex items-center justify-between">'
        '<span class="text-caption text-foreground">Corner radius'
        '<span class="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-primary align-middle" title="Customized — overrides the theme default" aria-hidden="true"></span>'
        '</span>'
        '<button type="button" class="flex h-7 w-7 items-center justify-center rounded-control text-caption text-muted '
        'transition-feedback hover:bg-canvas hover:text-danger" title="Reset Corner radius to theme default" '
        'aria-label="Reset Corner radius to theme default">✕</button>'
        '</div>'
        '<div class="mt-1 flex items-center gap-2">'
        '<input type="range" min="0" max="24" value="4" class="h-1.5 flex-1 cursor-pointer" style="accent-color:var(--ai-color-primary);" aria-label="Corner radius slider">'
        '<input type="text" value="4" class="h-8 w-12 rounded-control border border-border bg-canvas px-1.5 text-center font-mono '
        'text-micro text-foreground" aria-label="Corner radius value">'
        '<span class="text-micro text-muted">px</span>'
        '</div>'
        '<div class="mt-0.5 flex justify-between text-micro text-muted"><span>0</span><span>theme default: 10</span><span>24</span></div>'
        '</div>'
    )


# ---------------------------------------------------------------------------
# Chrome fragments
# ---------------------------------------------------------------------------
def seg_control(options, active, label, extra_class=''):
    """Labeled segmented control; options = [(id, text)]."""
    buttons = ''
    for oid, text in options:
        if oid == active:
            buttons += (f'<button type="button" role="radio" aria-checked="true" class="rounded-control bg-primary px-2.5 py-1 '
                        f'text-micro font-semibold text-primary-contrast">{text}</button>')
        else:
            buttons += (f'<button type="button" role="radio" aria-checked="false" class="rounded-control px-2.5 py-1 text-micro '
                        f'font-semibold text-muted transition-feedback hover:text-foreground">{text}</button>')
    return (f'<div class="inline-flex shrink-0 rounded-control border border-border bg-canvas p-0.5 {extra_class}" '
            f'role="radiogroup" aria-label="{label}">{buttons}</div>')


def header(mode='design', mobile=False):
    design_active = 'bg-primary text-primary-contrast' if mode == 'design' else 'text-muted hover:text-foreground'
    code_active = 'bg-primary text-primary-contrast' if mode == 'code' else 'text-muted hover:text-foreground'
    if mobile:
        design_href = 'designer-mobile.html'
        code_href = 'designer-mobile-code-keyboard.html'
    else:
        design_href = 'designer-desktop.html'
        code_href = 'designer-code-mode.html'

    if mode == 'design':
        toggle_href = code_href
        toggle_aria = 'Design mode active, switch to Code mode'
        toggle_inner = '<span class="size-[7px] rounded-full bg-primary" aria-hidden="true"></span><span>Design</span>'
    else:
        toggle_href = design_href
        toggle_aria = 'Code mode active, switch to Design mode'
        toggle_inner = '<span>Code</span><span class="size-[7px] rounded-full bg-primary" aria-hidden="true"></span>'

    return f'''
<header class="sticky top-0 z-30 flex h-8 shrink-0 items-center gap-1.5 border-b border-border bg-canvas px-2 md:h-14 md:gap-3 md:px-4">
  <a href="widget.html" class="flex shrink-0 items-center gap-1.5 rounded-control px-1.5 py-1 text-micro font-semibold text-muted transition-feedback hover:text-foreground md:px-2 md:py-1.5 md:text-caption" aria-label="Back to Holiday Sale Banner">
    <span aria-hidden="true">←</span>
    <span class="hidden sm:inline">Holiday Sale Banner</span>
  </a>
  <span class="hidden h-5 w-px bg-border sm:block" aria-hidden="true"></span>
  <h1 class="min-w-0 flex-1 truncate text-micro font-semibold text-foreground md:text-body">
    <span class="md:hidden">Customize</span>
    <span class="hidden md:inline"><span class="text-muted">Customize: </span>Holiday Sale Banner</span>
  </h1>
  <div class="hidden shrink-0 rounded-control border border-border bg-surface p-0.5 md:inline-flex" role="radiogroup" aria-label="Editor mode">
    <a href="{design_href}" role="radio" aria-checked="{'true' if mode == 'design' else 'false'}" class="rounded-control px-2 py-1 text-micro font-semibold transition-feedback {design_active} md:px-2.5">Design</a>
    <a href="{code_href}" role="radio" aria-checked="{'true' if mode == 'code' else 'false'}" class="rounded-control px-2 py-1 text-micro font-semibold transition-feedback {code_active} md:px-2.5">&lt;/&gt; Code</a>
  </div>
  <a href="{toggle_href}" class="flex h-6 shrink-0 items-center gap-1 rounded-full border border-primary bg-primary-subtle px-1.5 text-micro font-semibold text-primary md:hidden" aria-label="{toggle_aria}">
    {toggle_inner}
  </a>
  <span class="hidden shrink-0 items-center gap-1.5 rounded-full border border-warning bg-surface px-2.5 py-1 text-micro font-semibold text-warning sm:inline-flex" title="You have unsaved changes">
    <span class="h-1.5 w-1.5 rounded-full bg-warning" aria-hidden="true"></span>Unsaved changes
  </span>
  <span class="inline-flex size-2 shrink-0 rounded-full bg-warning sm:hidden" title="Unsaved changes" aria-label="Unsaved changes"></span>
  <span class="hidden shrink-0 text-micro text-muted xl:inline">Applies to your live embed immediately</span>
  <button type="button" class="hidden shrink-0 items-center gap-1.5 rounded-control border border-border bg-surface px-3 py-1.5 text-caption font-semibold text-muted transition-feedback hover:text-danger md:inline-flex">
    <svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A4.5 4.5 0 0 1 8.5 1.5h.3M16 14.5a4.5 4.5 0 0 1-4.5 4h-.3" opacity="0"/><path d="M3.5 6.5 2 10l3.5 1.5M16.5 13.5 18 10l-3.5-1.5"/><path d="M5.5 8.5A4.5 4.5 0 0 1 14.5 7M14.5 11.5A4.5 4.5 0 0 1 5.5 13"/></svg>
    Discard
  </button>
  <button type="button" class="inline-flex shrink-0 items-center gap-1 rounded-control bg-primary px-2 py-1 text-micro font-semibold text-primary-contrast transition-feedback md:gap-1.5 md:px-3 md:py-1.5 md:text-caption">
    <svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 10.5 4 4 8-9"/></svg>
    Save
  </button>
  <button type="button" class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-control border border-border bg-surface text-title leading-none text-muted md:hidden" aria-label="More actions — includes Discard">⋮</button>
</header>'''



DEVICE_ICONS = {
    'desktop': '<svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="10" rx="1.5"/><path d="M7 16.5h6M10 13.5v3"/></svg>',
    'tablet': '<svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="2.5" width="12" height="15" rx="1.5"/><path d="M8.5 14.5h3"/></svg>',
    'mobile': '<svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2.5" width="8" height="15" rx="1.5"/><path d="M9 14.5h2"/></svg>',
}


def device_control(active):
    """Viewport segmented control: SVG icons (emoji render unreliably in
    headless/headful chromium), text labels hidden on narrow widths."""
    buttons = ''
    for oid, text in [('desktop', 'Desktop'), ('tablet', 'Tablet'), ('mobile', 'Mobile')]:
        state = 'aria-checked="true"' if oid == active else 'aria-checked="false"'
        tone = 'bg-primary text-primary-contrast' if oid == active else 'text-muted transition-feedback hover:text-foreground'
        buttons += (f'<button type="button" role="radio" {state} class="flex items-center gap-1.5 rounded-control px-2 py-1 '
                    f'text-micro font-semibold {tone}">{DEVICE_ICONS[oid]}'
                    f'<span class="hidden md:inline">{text}</span><span class="sr-only md:hidden">{text}</span></button>')
    return (f'<div class="inline-flex shrink-0 rounded-control border border-border bg-canvas p-0.5" '
            f'role="radiogroup" aria-label="Preview device width">{buttons}</div>')


def stage_toolbar(context_active, device_active='desktop'):
    devices = device_control(device_active)
    ctxs = seg_control([('owner', 'Your site'), ('dark', 'Dark page'), ('checker', 'Checkerboard'), ('custom', 'Custom…')],
                       context_active, 'Preview page context')
    return f'''
    <div class="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-surface px-3 py-2 md:px-4">
      {devices}
      <span class="hidden h-5 w-px bg-border sm:block" aria-hidden="true"></span>
      <span class="text-micro font-semibold uppercase tracking-wider text-muted">Page</span>
      {ctxs}
      <button type="button" class="ml-auto flex h-7 w-7 items-center justify-center rounded-control text-muted transition-feedback hover:bg-canvas hover:text-foreground" title="Reload preview" aria-label="Reload preview">
        <svg class="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.5 8A6.5 6.5 0 1 0 17 11.5"/><path d="M16.5 3.5v4h-4"/></svg>
      </button>
    </div>'''


# The default canvas is the owner's actual site inside a faux browser. The
# alternate contexts retain the contrast-checking states without turning the
# designer back into an isolated widget thumbnail.
CONTEXT_NAMES = {
    'owner': 'your site',
    'light': 'your site',  # backwards-compatible alias while regenerating
    'dark': 'dark page',
    'checker': 'checkerboard',
    'custom': 'custom page',
}


def stage(context, device_label='960px', width=960, tokens=DRAFT, frame_min_h='min-h-[560px]', h3_extra=''):
    normalized = 'owner' if context in ('owner', 'light', 'checker', 'custom') else context
    ctx_name = CONTEXT_NAMES[context]
    toolbar_context = 'owner' if context == 'light' else context
    return f'''
    {stage_toolbar(toolbar_context)}
    <div class="flex-1 overflow-x-auto overflow-y-auto bg-canvas">
      <div class="mx-auto w-max min-w-full">
        <div class="m-3 md:m-5">
          <div class="flex {frame_min_h} items-start justify-center">
            {site_canvas(tokens, normalized, width, h3_extra)}
          </div>
        </div>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border bg-surface px-3 py-2 text-micro text-muted md:px-4">
      <span><strong class="font-semibold text-foreground">{device_label}</strong> frame</span>
      <span aria-hidden="true">·</span><span>theme: <strong class="font-semibold text-foreground">midnight</strong></span>
      <span aria-hidden="true">·</span><span>3 announcements</span>
      <span aria-hidden="true">·</span><span>context: {ctx_name}</span>
      <span class="ml-auto hidden md:inline">scrolls horizontally when the frame is wider than your screen — the preview is never squished</span>
    </div>'''


def annotation(text):
    return (f'<div class="mt-3 rounded-card border border-dashed border-primary bg-surface p-2.5 text-micro text-muted">'
            f'<strong class="font-semibold text-primary">Design note:</strong> {text}</div>')


def design_panel(mobile_accordions=False):
    """Left control panel: theme gallery + colors + radius visible; typography/
    layout behind disclosure. On the mobile variant the open sections render as
    accordions (▾) to depict the collapsible mobile pattern."""
    thumbs = ''.join(theme_thumb(t, t['id'] == 'midnight') for t in THEMES)

    if mobile_accordions:
        theme_head = '<span class="flex items-center gap-1 text-caption font-semibold text-foreground"><span class="text-primary">▾</span> Theme</span>'
        colors_head = '<span class="flex items-center gap-1 text-caption font-semibold text-foreground"><span class="text-primary">▾</span> Colors <span class="ml-1 rounded-full bg-primary px-1.5 py-0.5 text-micro font-bold text-primary-contrast">1</span></span>'
    else:
        theme_head = '<span class="text-caption font-semibold text-foreground">Theme</span>'
        colors_head = '<span class="text-caption font-semibold text-foreground">Colors</span>'

    sheet_class = 'max-lg:h-1/2 max-lg:shrink-0 max-lg:overflow-y-auto max-lg:rounded-t-card max-lg:shadow-raised' if mobile_accordions else ''
    sheet_handle = '<div class="flex h-5 shrink-0 items-start justify-center pt-1 lg:hidden" aria-hidden="true"><span class="h-1 w-9 rounded-full bg-border"></span></div>' if mobile_accordions else ''

    return f'''
  <aside class="order-2 flex w-full flex-col border-t border-border bg-surface {sheet_class} lg:order-1 lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] lg:w-[340px] lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-t-0 xl:w-[360px]" aria-label="Design controls">
    {sheet_handle}
    <div class="flex-1 px-4 py-4">

      <section aria-label="Theme">
        <div class="flex items-center justify-between">{theme_head}
          <span class="text-micro text-muted">radio group · arrow keys move</span>
        </div>
        <div class="mt-2 flex snap-x gap-2 overflow-x-auto pb-1 lg:grid lg:grid-cols-2 lg:overflow-visible lg:pb-5" role="radiogroup" aria-label="Theme">
          {thumbs}
        </div>
        <div class="flex items-center gap-2 rounded-control border border-border bg-canvas px-2.5 py-1.5 text-micro text-muted">
          <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true"></span>
          <span><strong class="font-semibold text-foreground">2 customizations</strong> carried over the Midnight base</span>
          <button type="button" class="ml-auto shrink-0 whitespace-nowrap font-semibold text-primary underline underline-offset-2">Reset all</button>
        </div>
      </section>

      <section class="mt-5" aria-label="Colors">
        {colors_head}
        <div class="mt-1">
          {color_row('Background', '#14171c')}
          {color_row('Text', '#eef1f5')}
          {color_row('Accent', '#fa5252', overridden=True)}
          {color_row('Border', '#2b313b')}
        </div>
      </section>

      <section class="mt-4" aria-label="Shape">
        <span class="text-caption font-semibold text-foreground">Shape</span>
        {radius_control()}
      </section>

      <details class="mt-4 rounded-card border border-border bg-canvas px-3 py-2.5">
        <summary class="cursor-pointer list-none text-caption font-semibold text-foreground"><span class="mr-1 text-muted">▸</span>Fine-tune typography <span class="ml-1 text-micro font-normal text-muted">(3)</span></summary>
        <div class="pt-2 text-micro text-muted">Font family, base size, title size — sliders + curated select in the real build.</div>
      </details>
      <details class="mt-2 rounded-card border border-border bg-canvas px-3 py-2.5">
        <summary class="cursor-pointer list-none text-caption font-semibold text-foreground"><span class="mr-1 text-muted">▸</span>Layout &amp; spacing <span class="ml-1 text-micro font-normal text-muted">(4)</span></summary>
        <div class="grid grid-cols-2 gap-2 pt-2">
          <label class="block text-micro font-semibold text-foreground">Include up to
            <input type="number" min="1" max="25" value="10" class="mt-1 h-8 w-full rounded-control border border-border bg-surface px-2 font-mono text-micro text-foreground" aria-label="Include up to items">
          </label>
          <label class="block text-micro font-semibold text-foreground">Visible at once
            <select class="mt-1 h-8 w-full rounded-control border border-border bg-surface px-2 text-micro text-foreground" aria-label="Visible at once"><option>1</option><option selected>3</option><option>5</option></select>
          </label>
        </div>
        <p class="m-0 mt-1.5 text-micro text-muted">Count is layout-owned here; the platform still validates the legacy 1–25 payload guardrail. Item spacing and item padding use slider + number combos in the real build.</p>
      </details>

      <a href="designer-code-mode.html" class="mt-5 flex items-center justify-center gap-2 rounded-card border border-border bg-canvas px-3 py-2.5 text-caption font-semibold text-foreground transition-feedback hover:border-primary">
        <span aria-hidden="true">&lt;/&gt;</span> Custom CSS — power path
      </a>
      <p class="mt-2 text-center text-micro text-muted">Name, domains, lifecycle, and restricted message live in <a class="font-semibold text-primary underline underline-offset-2" href="widget-settings.html">widget Settings</a>. Item count is layout-owned here.</p>
    </div>
  </aside>'''


def mockup_bar(active):
    links = [('desktop', 'designer-desktop.html'), ('mobile', 'designer-mobile.html'),
             ('mobile code', 'designer-mobile-code-keyboard.html'),
             ('code mode', 'designer-code-mode.html'), ('dark context', 'designer-dark-context.html')]
    parts = ''.join(
        f'<a class="text-primary underline" href="{href}">{label}</a>' if label != active
        else f'<span class="font-semibold text-foreground">{label}</span>'
        for label, href in links)
    return (f'<nav id="mockup-bar" class="fixed bottom-3 right-3 z-50 flex max-w-[calc(100vw-24px)] items-center gap-2 overflow-x-auto whitespace-nowrap rounded-card border '
            f'border-border bg-surface/90 px-3 py-1.5 text-micro text-muted opacity-90 shadow-card backdrop-blur">'
            f'<span class="font-semibold text-foreground">Designer:</span>{parts}'
            f'<a class="text-primary underline" href="widget.html">widget.html</a>'
            f'<a class="text-primary underline" href="index.html">← index</a></nav>')


def page(title, body, active):
    html = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} — AnnounceIt mockup</title>
<link rel="stylesheet" href="assets/app.css">
</head>
<body class="bg-canvas text-foreground">
{body}
{mockup_bar(active)}
</body>
</html>
'''
    # Generated conditional fragments can otherwise leave whitespace-only lines.
    return '\n'.join(line.rstrip() for line in html.splitlines()) + '\n'



# ---------------------------------------------------------------------------
# Final mobile Code-mode keyboard state
# ---------------------------------------------------------------------------
def mobile_code_keyboard_header():
    """Static compact mobile header inside the simulated phone, independent of browser width."""
    return """
<header class="flex h-8 shrink-0 items-center gap-1.5 border-b border-border bg-canvas px-2">
  <a href="widget.html" class="flex shrink-0 items-center rounded-control px-1 py-1 text-micro font-semibold text-muted" aria-label="Back to Holiday Sale Banner">←</a>
  <h1 class="min-w-0 flex-1 truncate text-micro font-semibold text-foreground">Customize</h1>
  <a href="designer-mobile.html" class="flex h-6 shrink-0 items-center gap-1 rounded-full border border-primary bg-primary-subtle px-1.5 text-micro font-semibold text-primary" aria-label="Code mode active, switch to Design mode">
    <span>Code</span><span class="size-[7px] rounded-full bg-primary" aria-hidden="true"></span>
  </a>
  <span class="inline-flex size-2 shrink-0 rounded-full bg-warning" title="Unsaved changes" aria-label="Unsaved changes"></span>
  <button type="button" class="inline-flex shrink-0 items-center gap-1 rounded-control bg-primary px-2 py-1 text-micro font-semibold text-primary-contrast">
    <svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4 10.5 4 4 8-9"/></svg>
    Save
  </button>
  <button type="button" class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-control border border-border bg-surface text-title leading-none text-muted" aria-label="More actions — includes Discard">⋮</button>
</header>"""


def mobile_keyboard_preview():
    """Compressed live host-page preview shown above the editor while the keyboard is open."""
    return """
      <div class="h-full overflow-hidden" style="background:#fbf4e8;color:#342820;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
        <div class="px-3 pt-2">
          <div class="h-1.5 w-24 rounded-full" style="background:#8a7154;"></div>
          <div class="mt-1.5 h-2.5 w-4/5 rounded-full" style="background:#e6d5b8;"></div>
          <section class="mt-2 rounded-md p-2" aria-label="Live widget preview" style="background:#14171c;color:#eef1f5;border:1px solid #2b313b;border-radius:4px;">
            <h3 style="margin:0;font-size:12px;line-height:1.25;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:#fa5252;">Holiday sale: 25% off everything</h3>
            <p style="margin:4px 0 0;font-size:10px;line-height:1.4;">Use code HOLIDAY25 — ends Dec 24.</p>
            <div style="margin-top:6px;border-top:1px solid #2b313b;padding-top:5px;">
              <h3 style="margin:0;font-size:11px;line-height:1.25;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:#fa5252;">Extended holiday hours</h3>
            </div>
          </section>
          <div class="mt-2 h-1.5 w-3/5 rounded-full" style="background:#e6d5b8;"></div>
        </div>
      </div>"""


def mobile_keyboard_editor():
    """Monaco-only mobile editor: no extra panel chrome between divider and keyboard."""
    rows = [
        (1, '<span style="color:#6a9955;">/* announceit:design-tokens — generated */</span>'),
        (2, '<span style="color:#d7ba7d;">.announceit-widget</span> <span style="color:#c586c0;">{</span>'),
        (3, '  <span style="color:#9cdcfe;">--aw-bg</span>: <span style="color:#ce9178;">#14171c</span>;'),
        (4, '  <span style="color:#9cdcfe;">--aw-text</span>: <span style="color:#ce9178;">#eef1f5</span>;'),
        (5, '  <span style="color:#9cdcfe;">--aw-accent</span>: <span style="color:#ce9178;">#fa5252</span>;'),
        (6, '<span style="color:#c586c0;">}</span>'),
        (7, ''),
        (8, '<span style="color:#d7ba7d;">.announceit-feed h3</span> <span style="color:#c586c0;">{</span>'),
        (9, '  <span style="color:#9cdcfe;">text-transform</span>: <span style="color:#ce9178;">uppercase</span>;'),
        (10, '  <span style="color:#9cdcfe;">letter-spacing</span>: <span style="color:#ce9178;">0.04em</span>;'),
        (11, '<span style="color:#c586c0;">}</span>'),
        (12, ''),
        (13, '<span style="color:#d7ba7d;">.announceit-feed article</span> <span style="color:#c586c0;">{</span>'),
        (14, '  <span style="color:#9cdcfe;text-decoration:underline wavy #f44747;text-underline-offset:3px;">colour</span><span style="text-decoration:underline wavy #f44747;text-underline-offset:3px;">: <span style="color:#ce9178;">#fff</span>;</span>'),
        (15, '  <span style="color:#9cdcfe;">box-shadow</span>: <span style="color:#ce9178;">0 4px 14px rgb(0 0 0 / 35%</span><span style="text-decoration:underline wavy #f44747;text-underline-offset:3px;">;</span><span class="ml-1 inline-block h-3 w-px align-middle" style="background:#d4d4d4;"></span>'),
    ]
    body = ''.join(
        f'<div class="flex"><span class="w-7 shrink-0 select-none pr-2 text-right" style="color:#5a6370;">{n}</span>'
        f'<span class="whitespace-pre">{inner}</span></div>'
        for n, inner in rows
    )
    return f"""
      <div class="h-full overflow-hidden font-mono text-[10.5px] leading-[1.55]" style="background:#1e1e1e;color:#d4d4d4;">
        <div class="h-full overflow-x-auto px-0 py-1.5">{body}</div>
      </div>"""


def keyboard_visual():
    """Static mobile keyboard silhouette. It represents OS chrome, not app UI."""
    row1 = ''.join('<span class="h-6 flex-1 rounded-[4px] bg-surface shadow-card"></span>' for _ in range(10))
    row2 = ''.join('<span class="h-6 flex-1 rounded-[4px] bg-surface shadow-card"></span>' for _ in range(9))
    row3 = ''.join('<span class="h-6 flex-1 rounded-[4px] bg-surface shadow-card"></span>' for _ in range(7))
    return f"""
      <div class="h-[244px] shrink-0 border-t border-border bg-canvas px-2 pb-2 pt-1.5" aria-label="Simulated mobile keyboard">
        <div class="flex h-6 items-center gap-2 border-b border-border text-micro text-muted">
          <span class="font-semibold">“Holiday”</span><span>sale</span><span>25%</span>
          <span class="ml-auto">⌄</span>
        </div>
        <div class="mt-2 flex gap-1">{row1}</div>
        <div class="mt-1.5 flex gap-1 px-3">{row2}</div>
        <div class="mt-1.5 flex gap-1 px-7">{row3}</div>
        <div class="mt-1.5 flex gap-1.5">
          <span class="h-7 w-12 rounded-[4px] bg-surface shadow-card"></span>
          <span class="h-7 flex-1 rounded-[4px] bg-surface shadow-card"></span>
          <span class="h-7 w-16 rounded-[4px] bg-primary shadow-card"></span>
        </div>
      </div>"""


mobile_code_keyboard_body = f"""
<main class="min-h-screen bg-canvas px-3 py-4 md:px-6 md:py-6">
  <div class="mx-auto grid max-w-[1060px] grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[auto_minmax(0,1fr)]">
    <div class="mx-auto flex w-full max-w-[390px] flex-col overflow-hidden rounded-[24px] border border-border bg-canvas shadow-raised" style="height:min(780px, calc(100dvh - 2rem));" aria-label="Final mobile Code mode with keyboard open">
      {mobile_code_keyboard_header()}
      <div class="h-[136px] shrink-0">{mobile_keyboard_preview()}</div>
      <div class="h-[5px] shrink-0" style="background:linear-gradient(to bottom,rgb(255 255 255/.68),rgb(0 0 0/.24) 34%,rgb(0 0 0/.72) 52%,rgb(0 0 0/.24) 68%,rgb(255 255 255/.2));" aria-hidden="true"></div>
      <div class="min-h-0 flex-1">{mobile_keyboard_editor()}</div>
      {keyboard_visual()}
    </div>

    <section class="min-w-0 rounded-card border border-border bg-surface p-4 shadow-card" aria-labelledby="mobile-code-final-h">
      <p class="m-0 text-micro font-semibold uppercase tracking-wider text-primary">Final direction · mobile only</p>
      <h1 id="mobile-code-final-h" class="m-0 mt-1 text-title font-semibold text-foreground">Code mode with keyboard open</h1>
      <p class="m-0 mt-2 max-w-[68ch] text-caption text-muted">
        Approved composition: skinny global header → live preview → exact 5px neutral divider → Monaco → keyboard.
        The outer designer does not scroll. Preview and Monaco are sibling regions; only their own content may scroll.
      </p>

      <div class="mt-4 grid gap-3 md:grid-cols-2">
        <div class="rounded-card border border-border bg-canvas p-3">
          <h2 class="m-0 text-caption font-semibold text-foreground">Header contract</h2>
          <ul class="m-0 mt-2 list-none space-y-1.5 p-0 text-micro text-muted">
            <li><strong class="text-foreground">Mode pill:</strong> mobile shows only the current mode — <code>● Design</code> or <code>Code ●</code>. Tap toggles; animation moves the knob/word.</li>
            <li><strong class="text-foreground">Accessibility:</strong> accessible name includes state and destination — “Code mode active, switch to Design mode.”</li>
            <li><strong class="text-foreground">Save:</strong> stays explicit in the header.</li>
            <li><strong class="text-foreground">Overflow ⋮:</strong> contains Discard changes, Preview without custom CSS, and secondary options.</li>
          </ul>
        </div>
        <div class="rounded-card border border-border bg-canvas p-3">
          <h2 class="m-0 text-caption font-semibold text-foreground">Layout contract</h2>
          <ul class="m-0 mt-2 list-none space-y-1.5 p-0 text-micro text-muted">
            <li>Preview receives roughly <code>clamp(64px, 28%, 160px)</code> of post-keyboard space; editor takes the remainder.</li>
            <li>The 5px divider is visual only — a neutral dual-edge line, never a button row and never widget-accent tinted.</li>
            <li>Editor-local extras may use an editor toolbar when needed; global mode/save controls stay in the header.</li>
            <li>No outer page scroll and no scrollbox inside a scrollbox.</li>
          </ul>
        </div>
      </div>

      <div class="mt-3 overflow-x-auto rounded-card border border-border bg-canvas p-3">
        <h2 class="m-0 text-caption font-semibold text-foreground">Keyboard reaction matrix</h2>
        <table class="mt-2 w-full min-w-[520px] border-collapse text-left text-micro">
          <thead><tr class="border-b border-border text-muted"><th class="py-1 pr-3 font-semibold">State</th><th class="py-1 pr-3 font-semibold">Design mode</th><th class="py-1 font-semibold">Code mode</th></tr></thead>
          <tbody class="align-top text-muted">
            <tr class="border-b border-border"><th class="py-1.5 pr-3 font-semibold text-foreground">Keyboard closed</th><td class="py-1.5 pr-3">Canvas-first, half-height control sheet; Save stays visible and Discard remains in ⋮ at narrow widths.</td><td class="py-1.5">Same split composition with more editor/preview height; Discard may remain in ⋮ to preserve horizontal space.</td></tr>
            <tr class="border-b border-border"><th class="py-1.5 pr-3 font-semibold text-foreground">Keyboard open</th><td class="py-1.5 pr-3">Active input stays directly above keyboard; unrelated controls collapse rather than nesting scroll regions.</td><td class="py-1.5">Composition shown here. Save remains visible; Discard lives in ⋮ if width is constrained.</td></tr>
            <tr><th class="py-1.5 pr-3 font-semibold text-foreground">Keyboard closing</th><td class="py-1.5 pr-3" colspan="2">Layout expands in place; focus, selection, dirty state, and preview position are preserved.</td></tr>
          </tbody>
        </table>
      </div>

      <div class="mt-3 rounded-card border border-dashed border-primary bg-primary-subtle p-3 text-micro text-muted">
        <strong class="font-semibold text-primary">Implementation note:</strong> the designer root must respond to visual-viewport/keyboard resizing and own the remaining height. If the browser merely pushes the page upward, the header, divider, cursor, and keyboard alignment will drift. Invalid-CSS details and heavier editor tools belong to the keyboard-closed/workbench state, not this minimal typing state.
      </div>
    </section>
  </div>
</main>"""

# ---------------------------------------------------------------------------
# Page 1 — desktop route, light page context, mid-edit dirty state
# ---------------------------------------------------------------------------
desktop_body = f'''
<div class="flex min-h-screen flex-col">
  {header('design')}
  <div class="flex flex-1 flex-col lg:flex-row">
    {design_panel()}
    <main class="order-1 flex min-w-0 flex-1 flex-col lg:order-2" aria-label="Preview">
      {stage('owner')}
      <div class="bg-canvas px-3 pb-6 md:px-5">
        {annotation('The default preview is the owner’s site inside a faux browser frame — “will this look right on MY site?” is answered before save. Dark / Checkerboard / Custom remain contrast-checking alternates.')}
        {annotation('Theme thumbnails are pure-CSS miniatures rendered from each theme’s real tokens, while the main canvas shows the embedded result in page context.')}
      </div>
    </main>
  </div>
</div>'''

# ---------------------------------------------------------------------------
# Page 2 — mobile evaluation (360px). Same responsive skeleton; mobile state
# depicted: accordions, Save visible / Discard in overflow, scrollable stage.
# ---------------------------------------------------------------------------
mobile_body = f'''
<div class="flex h-dvh min-h-screen flex-col overflow-hidden lg:h-auto lg:overflow-visible">
  {header('design', mobile=True)}
  <div class="flex min-h-0 flex-1 flex-col lg:flex-row">
    {design_panel(mobile_accordions=True)}
    <main class="order-1 flex min-h-0 min-w-0 flex-1 flex-col lg:order-2" aria-label="Preview">
      {stage('owner', frame_min_h='min-h-[300px]')}
    </main>
  </div>
</div>'''

# ---------------------------------------------------------------------------
# Page 3 — Code mode: mock Monaco, warning strip, error status, bisect toggle
# ---------------------------------------------------------------------------
def css_line(num, inner):
    return (f'<div class="flex"><span class="w-9 shrink-0 select-none pr-3 text-right" style="color:#5a6370;">{num}</span>'
            f'<span class="whitespace-pre">{inner}</span></div>')


def code_editor():
    C = 'color:#6a9955;'      # comment green
    S = 'color:#d7ba7d;'      # selector tan
    P = 'color:#9cdcfe;'      # property blue
    V = 'color:#ce9178;'      # value orange
    PU = 'color:#c586c0;'     # punctuation/at-keyword mauve
    sq = 'text-decoration:underline wavy #f44747;text-underline-offset:3px;'
    lines = [
        (1, f'<span style="{C}">/* announceit:design-tokens — generated from the Design controls.</span>'),
        (2, f'<span style="{C}">   Editing the Design controls rewrites this block. */</span>'),
        (3, f'<span style="{S}">.announceit-widget</span> <span style="{PU}">{{</span>'),
        (4, f'  <span style="{P}">--aw-bg</span>: <span style="{V}">#14171c</span>;'),
        (5, f'  <span style="{P}">--aw-text</span>: <span style="{V}">#eef1f5</span>;'),
        (6, f'  <span style="{P}">--aw-accent</span>: <span style="{V}">#fa5252</span>;'),
        (7, f'  <span style="{P}">--aw-border</span>: <span style="{V}">#2b313b</span>;'),
        (8, f'  <span style="{P}">--aw-radius</span>: <span style="{V}">4px</span>;'),
        (9, f'<span style="{PU}">}}</span>'),
        (10, f'<span style="{C}">/* announceit:end */</span>'),
        (11, ''),
        (12, f'<span style="{C}">/* — your custom CSS below — applies to the live embed on save — */</span>'),
        (13, f'<span style="{S}">.announceit-feed h3</span> <span style="{PU}">{{</span>'),
        (14, f'  <span style="{P}">text-transform</span>: <span style="{V}">uppercase</span>;'),
        (15, f'  <span style="{P}">letter-spacing</span>: <span style="{V}">0.04em</span>;'),
        (16, f'<span style="{PU}">}}</span>'),
        (17, ''),
        (18, f'<span style="{S}">.announceit-feed article</span> <span style="{PU}">{{</span>'),
        (19, f'  <span style="{P}{sq}">colour</span><span style="{sq}">: <span style="{V}">#fff</span>;</span>'),
        (20, f'  <span style="{P}">box-shadow</span>: <span style="{V}{sq}">0 4px 14px rgb(0 0 0 / 35%</span><span style="{sq}">;</span>'),
        (21, f'<span style="{PU}">}}</span>'),
    ]
    body = ''.join(css_line(n, inner) for n, inner in lines)
    return f'''
    <div class="flex min-h-[420px] flex-1 flex-col" style="background:#1e1e1e;color:#d4d4d4;">
      <div class="flex items-center gap-2 px-3 py-1.5 text-micro" style="background:#252526;color:#9d9d9d;border-bottom:1px solid #333;">
        <span class="font-semibold" style="color:#d4d4d4;">custom-css</span>
        <span aria-hidden="true">·</span><span>monaco · vs-dark</span>
        <span class="ml-auto" aria-hidden="true">⌘S saves</span>
      </div>
      <div class="flex-1 overflow-x-auto px-0 py-2 font-mono text-[12.5px] leading-[1.55]">{body}</div>
    </div>'''


code_body = f'''
<div class="flex min-h-screen flex-col">
  {header('code')}
  <div class="flex flex-1 flex-col lg:flex-row">
    <aside class="order-2 flex w-full flex-col border-t border-border bg-surface lg:order-1 lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] lg:w-[480px] lg:shrink-0 lg:border-r lg:border-t-0" aria-label="Custom CSS editor">
      <div class="flex items-start gap-2 border-b border-warning bg-surface px-3 py-2.5">
        <svg class="mt-0.5 h-4 w-4 shrink-0 text-warning" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3 2.5 16.5h15L10 3Z"/><path d="M10 8v3.5"/><circle cx="10" cy="14" r="0.4" fill="currentColor"/></svg>
        <p class="flex-1 text-micro text-muted"><strong class="font-semibold text-foreground">Custom CSS applies to your live embed after save.</strong> It is sanitized server-side, but broken CSS can hide your widget. The token block at the top is generated — editing the Design controls rewrites it.
          <a href="#" class="ml-1 font-semibold text-primary underline underline-offset-2">Learn more</a></p>
        <button type="button" class="shrink-0 rounded-control px-1 text-caption text-muted hover:text-foreground" aria-label="Dismiss warning">✕</button>
      </div>
      {code_editor()}
      <div class="border-t border-border bg-surface px-3 py-2.5">
        <div class="flex items-center gap-2 text-micro">
          <svg class="h-4 w-4 shrink-0 text-danger" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><path d="M10 6.5V11"/><circle cx="10" cy="13.6" r="0.4" fill="currentColor"/></svg>
          <span class="font-semibold text-danger">2 declarations invalid</span>
          <span class="text-muted">— they will be ignored by browsers (lines 19–20). Save is not blocked.</span>
        </div>
        <label class="mt-2 flex cursor-pointer items-center gap-2 text-caption text-foreground">
          <input type="checkbox" class="h-4 w-4" style="accent-color:var(--ai-color-primary);">
          Preview without custom CSS
          <span class="text-micro text-muted">— bisect whether your CSS or your content is the problem</span>
        </label>
      </div>
    </aside>
    <main class="order-1 flex min-w-0 flex-1 flex-col lg:order-2" aria-label="Preview">
      {stage('owner', h3_extra='text-transform:uppercase;letter-spacing:0.04em;font-size:13px;')}
      <div class="bg-canvas px-3 pb-6 md:px-5">
        {annotation('The preview above renders WITH the (broken) custom CSS layer — the valid uppercase/letter-spacing rules applied to the titles, while the two invalid declarations were dropped by the browser. Invalid CSS is surfaced as a non-blocking status line rather than blocking save.')}
        {annotation('Monaco follows the dashboard theme in the real build (vs-dark shown here). ⌘/Ctrl+S inside the editor triggers Save.')}
      </div>
    </main>
  </div>
</div>'''

# ---------------------------------------------------------------------------
# Page 4 — dark page context (the feature addition): Midnight on a dark page
# ---------------------------------------------------------------------------
dark_body = f'''
<div class="flex min-h-screen flex-col">
  {header('design')}
  <div class="flex flex-1 flex-col lg:flex-row">
    {design_panel()}
    <main class="order-1 flex min-w-0 flex-1 flex-col lg:order-2" aria-label="Preview">
      {stage('dark')}
      <div class="bg-canvas px-3 pb-6 md:px-5">
        {annotation('The same page-context canvas is shown with a dark customer-site treatment: the Midnight widget nearly disappears into the page. The widget theme is independent of dashboard dark mode; the surround simulates the customer site.')}
        {annotation('The faux customer site uses fixed literal colors, deliberately NOT dashboard theme tokens — it is a simulation of someone else’s website.')}
      </div>
    </main>
  </div>
</div>'''

pages = {
    'designer-desktop.html': page('Designer — dedicated route, desktop', desktop_body, 'desktop'),
    'designer-mobile.html': page('Designer — mobile evaluation', mobile_body, 'mobile'),
    'designer-code-mode.html': page('Designer — Code mode', code_body, 'code mode'),
    'designer-mobile-code-keyboard.html': page('Designer — mobile Code keyboard', mobile_code_keyboard_body, 'mobile code'),
    'designer-dark-context.html': page('Designer — dark page context', dark_body, 'dark context'),
}
for name, content in pages.items():
    with open(OUT / name, 'w') as f:
        f.write(content)
    print(f'wrote {name} ({len(content)} bytes)')
