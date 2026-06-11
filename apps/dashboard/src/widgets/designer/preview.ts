/**
 * Pure builder for the client-side widget preview (WP-16).
 *
 * The Designer's preview is rendered inside a SANDBOXED iframe via `srcdoc`, so
 * this module's job is to produce that document as a string from the in-progress
 * {@link WidgetConfig} plus sample announcement content. There are NO server
 * calls — the preview is computed entirely from the draft config while editing.
 *
 * Keeping this pure means the "does the preview apply themeId / tokens /
 * customCss / customHtml?" guarantees are unit-testable without a DOM.
 *
 * The rendered markup mirrors the embed runtime's structure
 * (`.announceit-feed > article > h3 + p`, theme class `announceit-theme-<id>`)
 * so what the user designs matches what the worker serves.
 */
import type { WidgetConfig } from '@announceit/types';
import { CSS_VAR_BY_TOKEN, resolveTokens, themeById } from './themes.js';

/** Minimal announcement shape the preview needs (title + body). */
export interface PreviewAnnouncement {
  readonly title: string;
  readonly content: string;
}

/** Supported preview viewports; widths drive the iframe container. */
export type PreviewViewport = 'desktop' | 'tablet' | 'mobile';

/** Pixel width used to frame each viewport in the preview pane. */
export const VIEWPORT_WIDTH: Readonly<Record<PreviewViewport, number>> = {
  desktop: 960,
  tablet: 640,
  mobile: 360,
};

/** Escapes a string for safe interpolation into HTML text/attribute context. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Base layout CSS (theme-agnostic). Styling reads design-token custom
 * properties so the resolved tokens fully drive appearance.
 */
const BASE_LAYOUT_CSS = `
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; }
body {
  background: var(--aw-bg);
  color: var(--aw-text);
  font-family: var(--aw-font);
  font-size: var(--aw-font-size);
  padding: 16px;
}
.announceit-feed {
  display: flex;
  flex-direction: column;
  gap: var(--aw-gap);
}
.announceit-feed article {
  border: 1px solid var(--aw-border);
  border-radius: var(--aw-radius);
  padding: var(--aw-padding);
  background: var(--aw-bg);
}
.announceit-feed h3 {
  margin: 0 0 6px;
  font-size: var(--aw-title-size);
  color: var(--aw-accent);
}
.announceit-feed p {
  margin: 0;
  line-height: 1.5;
}
`.trim();

/**
 * Builds the EFFECTIVE stylesheet applied to the preview: a `:root` block with
 * the fully-resolved tokens (theme defaults + overrides), the base layout CSS,
 * and finally the user's custom CSS so it can override everything above it.
 *
 * @param config - The configuration being previewed.
 * @returns A single CSS string ready to inline into a `<style>` element.
 */
export function buildEffectiveCss(config: WidgetConfig): string {
  const tokens = resolveTokens(config);
  const rootVars = Object.entries(tokens)
    .map(([key, value]) => {
      // Map token keys to their css variable; unknown keys are skipped.
      const cssVar = CSS_VAR_BY_TOKEN[key];
      return cssVar ? `  ${cssVar}: ${value};` : null;
    })
    .filter((line): line is string => line !== null)
    .join('\n');

  const root = `:root {\n${rootVars}\n}`;
  const custom = (config.customCss ?? '').trim();
  return [root, BASE_LAYOUT_CSS, custom].filter((part) => part.length > 0).join('\n\n');
}

/**
 * Builds the full sandboxed-iframe document for the preview.
 *
 * @param config - The configuration being previewed.
 * @param announcements - Sample/live announcement content to render.
 * @returns A complete HTML document string for `iframe.srcdoc`.
 */
export function buildPreviewDocument(
  config: WidgetConfig,
  announcements: readonly PreviewAnnouncement[],
): string {
  const themeId = themeById(config.themeId).id;
  const css = buildEffectiveCss(config);

  const items = announcements
    .map(
      (a) =>
        `<article><h3>${escapeHtml(a.title)}</h3><p>${escapeHtml(a.content)}</p></article>`,
    )
    .join('');

  // customHtml is reserved user content; it renders only inside the sandboxed,
  // script-disabled iframe, so it can never touch the dashboard DOM.
  const customHtml = config.customHtml ?? '';

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>${css}</style>
</head>
<body class="announceit-theme-${escapeHtml(themeId)}">
${customHtml}
<div class="announceit-feed announceit-theme-${escapeHtml(themeId)}">
${items}
</div>
</body>
</html>`;
}

/**
 * Sample announcements used to populate the preview while editing. Static and
 * client-side — never fetched — to honour the "no server calls during editing"
 * rule from the design spec.
 */
export const SAMPLE_ANNOUNCEMENTS: readonly PreviewAnnouncement[] = [
  {
    title: 'New: scheduled exports',
    content: 'You can now export your analytics as CSV on a recurring schedule.',
  },
  {
    title: 'Improved load times',
    content: 'The embedded widget now renders up to 40% faster on first paint.',
  },
  {
    title: 'Welcome to AnnounceIt',
    content: 'This is a live preview. Edit the design on the right to see changes instantly.',
  },
];
