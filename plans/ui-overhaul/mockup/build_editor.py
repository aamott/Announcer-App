#!/usr/bin/env python3
"""Generate the approved announcement-editor sheet mockup.

Built by string surgery on the generated widget.html so shell/list markup cannot
drift. Run from repo root: python3 plans/ui-overhaul/mockup/build_editor.py
Rebuild mockup CSS afterwards (see README.md).
"""

import re
from pathlib import Path

OUT = Path(__file__).parent
base = (OUT / "widget.html").read_text()

match = re.search(r"(<main[^>]*>)(.*)(</main>)", base, re.S)
if not match:
    raise RuntimeError("widget.html main element not found")
shell_pre = base[: match.start(1)] + match.group(1)
main_inner = match.group(2)
shell_post = match.group(3) + base[match.end(3) :]


def form_fields() -> str:
    return """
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


def actions() -> str:
    return """
      <div class="mt-5 flex items-center gap-2">
        <button type="button" class="rounded-control bg-primary-solid px-4 py-2 text-caption font-semibold text-primary-contrast">Save changes</button>
        <button type="button" class="rounded-control border border-border bg-surface px-4 py-2 text-caption font-semibold text-foreground">Cancel</button>
        <button type="button" class="ml-auto text-caption font-semibold text-danger">Delete…</button>
      </div>"""


annotation = """
    <div class="mb-4 rounded-card border border-border bg-canvas px-4 py-3 text-caption text-muted" data-annotation>
      <p class="m-0"><strong class="text-foreground">Approved editor sheet.</strong> Edit opens a sheet: bottom-anchored on phones, centered dialog on desktop. List stays visible behind the scrim. This reuses the <code>Sheet</code> primitive the Share dialog and filter sheet already need.</p>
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
        {actions()}
      </div>
    </div>"""

toolbar = '<div class="fixed bottom-3 right-3 z-50 flex gap-1 rounded-control border border-border bg-surface px-2.5 py-1.5 text-micro text-muted shadow-raised"><span>Approved editor sheet</span><a class="underline" href="index.html">index</a></div>'
page = shell_pre + annotation + main_inner + sheet + shell_post
page = page.replace("</body>", toolbar + "</body>")
page = re.sub(
    r"<title>.*?</title>",
    "<title>editor-sheet — AnnounceIt mockups</title>",
    page,
    count=1,
)
(OUT / "editor-sheet.html").write_text(page)
print("wrote editor-sheet.html")
