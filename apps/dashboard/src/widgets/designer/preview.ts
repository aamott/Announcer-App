/**
 * Pure builder for the client-side widget preview (WP-16).
 *
 * The Designer's preview is rendered inside a SANDBOXED iframe via `srcdoc`, so
 * this module's job is to produce that document as a string from the in-progress
 * {@link WidgetConfig} plus sample announcement content. There are NO server
 * calls — the preview is computed entirely from the draft config while editing.
 *
 * Keeping this pure means the "does the preview apply themeId / tokens /
 * customCss?" guarantees are unit-testable without a DOM.
 *
 * The rendered markup mirrors the embed runtime's structure
 * (`.announceit-feed > article > h3 + p`, theme class `announceit-theme-<id>`)
 * so what the user designs matches what the worker serves.
 */
import type { WidgetConfig } from '@announceit/types';
import {
  buildAnnouncementFeedMarkup,
  buildEffectiveCss,
  type FeedMarkupOptions,
} from '@announceit/widget-renderer';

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

export { buildEffectiveCss } from '@announceit/widget-renderer';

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
  const css = buildEffectiveCss(config);
  const markupOptions: FeedMarkupOptions = { feedLabel: 'Preview announcements' };
  const markup = buildAnnouncementFeedMarkup(config, announcements, markupOptions);
  // `customCss` is intentionally previewed, but must not be able to terminate
  // this document's style element before the iframe sandbox takes effect.
  const stylesheet = css.replace(/<\/style/gi, '<\\/style');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>${stylesheet}</style>
</head>
<body>
${markup}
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
