#!/usr/bin/env python3
"""Generate the announcement-editor comparison mockups (variants A/B/C).

Same widget page, same announcement, same form fields — three different
containers, so the comparison isolates the placement decision. Built by string
surgery on the generated widget.html so shell/list markup can never drift.

Run from repo root: python3 plans/ui-overhaul/mockup/build_editor.py
Rebuild mockup CSS afterwards (see README.md).
"""

import re
from pathlib import Path

OUT = Path(__file__).parent
base = (OUT / "widget.html").read_text()

# --- Surgery: split the base page into shell prefix / main inner / suffix ---
m = re.search(r"(<main[^>]*>)(.*)(</main>)", base, re.S)
shell_pre, main_inner, shell_post = base[: m.start(1)] + m.group(1), m.group(2), m.group(3) + base[m.end(3) :]

# Strip the read-only preview rail column for A/B so the editor owns the stage
# (the rail is orthogonal to the editor decision and would clutter compare shots).

# --- The shared form (identical fields in every variant) -------------------
def form_fields(accent: str = "") -> str:
    return f"""
      <div class="space-y-4">
        <div>
          <label for="ed-title" class="mb-1 block text-caption font-semibold text-foreground">Title</label>
          <input id="ed-title" type="text" value="Holiday sale: 25% off everything" class="w-full rounded-control border border-border bg-surface px-3 py-2 text-body text-foreground" />
        </div>
        <div>
          <label for="ed-content" class="mb-1 block text-caption font-semibold text-foreground">Message</label>
          <textarea id="ed-content" rows="3" class="w-full rounded-control border border-border bg-surface px-3 py-2 text-body text-foreground">Use code HOLIDAY25 at checkout — sale ends December 24th at midnight.</textarea>
          <p class="m-0 mt-1 text-micro text-muted">Shown under the title. Keep it short — a sentence or two.</p>
        </div>
        <fieldset>
          <legend class="mb-1 text-caption font-semibold text-foreground">When should it show?</legend>
          <div class="grid grid-cols-3 gap-1 rounded-control border border-border bg-canvas p-1" role="radiogroup" aria-label="When should it show?">
            <button type="button" role="radio" aria-checked="true" class="rounded-control border border-primary-border bg-primary-subtle px-2 py-1.5 text-caption font-semibold text-primary">Live now</button>
            <button type="button" role="radio" aria-checked="false" class="rounded-control px-2 py-1.5 text-caption font-semibold text-muted">Schedule</button>
            <button type="button" role="radio" aria-checked="false" class="rounded-control px-2 py-1.5 text-caption font-semibold text-muted">Draft</button>
          </div>
        </fieldset>
        <fieldset class="rounded-control border border-border px-3 py-2.5">
          <legend class="px-1 text-caption font-semibold text-foreground">Ends</legend>
          <label class="flex items-center gap-2 py-0.5 text-caption text-foreground">
            <input type="radio" name="ends" checked class="accent-current" /> Until I end it
          </label>
          <label class="flex items-center gap-2 py-0.5 text-caption text-muted">
            <input type="radio" name="ends" class="accent-current" /> Automatically on
            <input type="date" aria-label="End date" class="rounded-control border border-border bg-surface px-2 py-1 text-micro text-foreground" />
          </label>
        </fieldset>
      </div>"""

def actions(primary: str) -> str:
    return f"""
      <div class="mt-5 flex items-center gap-2">
        <button type="button" class="rounded-control bg-primary-solid px-4 py-2 text-caption font-semibold text-primary-contrast">{primary}</button>
        <button type="button" class="rounded-control border border-border bg-surface px-4 py-2 text-caption font-semibold text-foreground">Cancel</button>
        <button type="button" class="ml-auto text-caption font-semibold text-danger">Delete…</button>
      </div>"""

ANNOTE = "fixed bottom-3 right-3 z-50 flex gap-1 rounded-control border border-border bg-surface px-2.5 py-1.5 text-micro text-muted shadow-raised"
def annotebar(extra: str = "") -> str:
    links = '<a class="underline" href="editor-a-inline.html">A inline</a>·<a class="underline" href="editor-b-sheet.html">B sheet</a>·<a class="underline" href="editor-c-page.html">C page</a>·<a class="underline" href="index.html">index</a>'
    return f'<div class="{ANNOTE}"><span>{extra}</span>{links}</div>'

# ===========================================================================
# Variant A — inline expand: the edited row becomes the form, in place.
# ===========================================================================
row_open = f"""
<li class="block border-l-2 border-l-primary-solid bg-primary-subtle px-4 py-3" aria-label="Editing Holiday sale: 25% off everything">
          <div class="mb-3 flex items-center justify-between gap-2">
            <p class="m-0 text-caption font-semibold text-foreground">Editing announcement</p>
            <button type="button" class="rounded-control px-2 py-1 text-micro font-semibold text-muted">Collapse</button>
          </div>
          {form_fields()}
          {actions("Save changes")}
        </li>"""

# Replace the first live row <li> (the one containing "Holiday sale") with the open editor li.
main_a, n = re.subn(
    r'<li class="flex items-center gap-3 px-4 py-3\.5">(?:(?!</li>).)*Holiday sale(?:(?!</li>).)*</li>',
    row_open,
    main_inner,
    count=1,
    flags=re.S,
)
assert n == 1, "first-row surgery failed"
# Fallback if regex misses: just prepend after the Live now h3

annote_a = """
    <div class="mb-4 rounded-card border border-border bg-canvas px-4 py-3 text-caption text-muted" data-annotation>
      <p class="m-0"><strong class="text-foreground">Variant A — inline expand.</strong> Edit turns the row itself into the form; everything below shifts down. New announcement opens the same editor pinned to the top of the list.</p>
      <ul class="m-0 mt-1 list-disc pl-5">
        <li>Nothing ever covers anything — no overlay, no focus trap needed; the list is the page.</li>
        <li>Edits feel lightweight: one click, type, save. Best matches "update from your phone in 20 seconds".</li>
        <li>Cost: pushes the list down while open; two edits can't be open side-by-side without ambiguity (enforce one-open-at-a-time); long pages scroll the save button out of view.</li>
      </ul>
    </div>"""

page_a = shell_pre + annote_a + main_a + shell_post
page_a = page_a.replace("</body>", annotebar("A · inline") + "</body>")

# ===========================================================================
# Variant B — sheet: bottom sheet on phones, centered dialog on desktop.
# ===========================================================================
annote_b = """
    <div class="mb-4 rounded-card border border-border bg-canvas px-4 py-3 text-caption text-muted" data-annotation>
      <p class="m-0"><strong class="text-foreground">Variant B — sheet.</strong> Edit opens a sheet: bottom-anchored on phones, centered dialog on desktop. List stays visible behind the scrim. This reuses the <code>Sheet</code> primitive the Share dialog and filter sheet already need.</p>
      <ul class="m-0 mt-1 list-disc pl-5">
        <li>List context preserved behind the overlay; position in list never lost; one obvious place for focus.</li>
        <li>Thumb-reach bottom sheet is the native phone pattern for quick edits.</li>
        <li>Cost: modal means focus-trap/scroll-lock correctness matters; on phones the keyboard + sheet can squeeze the textarea; covers the very content you're editing about.</li>
      </ul>
    </div>"""

sheet = f"""
    <div class="fixed inset-0 z-40 bg-overlay" aria-hidden="true"></div>
    <div role="dialog" aria-modal="true" aria-labelledby="sheet-title" class="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[85vh] w-full flex-col rounded-t-2xl border border-border bg-surface shadow-raised md:inset-x-auto md:bottom-auto md:left-1/2 md:top-1/2 md:w-[520px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-card">
      <div class="flex items-center justify-between border-b border-border px-4 py-3">
        <p id="sheet-title" class="m-0 text-caption font-semibold text-foreground">Edit announcement</p>
        <button type="button" aria-label="Close editor" class="inline-flex size-8 items-center justify-center rounded-control text-muted">✕</button>
      </div>
      <div class="overflow-y-auto px-4 py-4">
        {form_fields()}
        {actions("Save changes")}
      </div>
    </div>"""

page_b = shell_pre + annote_b + main_inner + sheet + shell_post
page_b = page_b.replace("</body>", annotebar("B · sheet") + "</body>")

# ===========================================================================
# Variant C — dedicated page: the editor is its own route.
# ===========================================================================
main_c = f"""
    <div class="mx-auto max-w-[560px]">
      <p class="m-0 mb-3 text-caption"><a href="widget.html" class="text-primary underline">← Holiday Sale Banner</a></p>
      <h1 class="m-0 mb-1 text-heading font-semibold text-foreground">Edit announcement</h1>
      <p class="m-0 mb-5 text-caption text-muted">Live now on riverstonebakery.com · changes appear within a minute of saving</p>
      <div class="rounded-card border border-border bg-surface px-4 py-4 md:px-5 md:py-5">
        {form_fields()}
        {actions("Save changes")}
      </div>
      <div class="mb-4 mt-4 rounded-card border border-border bg-canvas px-4 py-3 text-caption text-muted" data-annotation>
        <p class="m-0"><strong class="text-foreground">Variant C — dedicated page.</strong> Edit navigates to <code>/widgets/:id/announcements/:aid</code>; New to <code>…/new</code>. The list is gone — this page is only the form.</p>
        <ul class="m-0 mt-1 list-disc pl-5">
          <li>Simplest possible implementation — no overlay, no focus trap, no one-open-at-a-time rule, deep-linkable and refresh-safe.</li>
          <li>Room to grow: scheduling, per-type fields, preview-all fit without squeezing.</li>
          <li>Cost: navigation for a two-field form; you lose sight of the list you're editing within; browser-back is the cancel path, which non-technical owners find heavier than a close button.</li>
        </ul>
      </div>
    </div>"""

page_c = shell_pre + main_c + shell_post
page_c = page_c.replace("</body>", annotebar("C · page") + "</body>")

for name, page in [("editor-a-inline.html", page_a), ("editor-b-sheet.html", page_b), ("editor-c-page.html", page_c)]:
    # retitle
    page = re.sub(r"<title>.*?</title>", f"<title>{name[:-5]} — AnnounceIt mockups</title>", page, count=1)
    (OUT / name).write_text(page)
    print("wrote", name)
