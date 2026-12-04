/**
 * Pure builder for the client-side widget preview (WP-16).
 *
 * The Designer's preview is rendered inside a SANDBOXED iframe via `srcdoc`, so
 * this module's job is to produce that document as a string from the in-progress
 * {@link WidgetConfig} plus selected announcement content. Content loading and
 * runtime-like selection happen in the dialog; this module stays pure so the
 * rendering transform remains deterministic while editing.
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
import { normalizeMaxItems } from './config.js';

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

/** An announcement row already ordered by the dashboard data-access layer. */
export type RuntimeOrderedAnnouncement = PreviewAnnouncement & {
  readonly published: boolean;
};

/**
 * Selects the announcements the live runtime would serve for the current edit.
 *
 * The dashboard announcement query already applies the runtime ordering
 * (`sort_order ASC`, then `created_at DESC`), so this function deliberately
 * preserves input order instead of reimplementing that ordering. It applies the
 * two remaining runtime semantics: only published rows are served, and the
 * in-progress `maxItems` value caps the already-ordered feed. Cap normalization
 * reuses the Designer's existing persisted-shape helper rather than duplicating
 * the runtime's edge-case coercion here. Unsaved announcement-editor drafts are
 * intentionally excluded because they are localStorage editor recovery state,
 * not content the runtime can serve.
 */
export function selectPreviewAnnouncements(
  orderedAnnouncements: readonly RuntimeOrderedAnnouncement[],
  maxItems: number | null | undefined,
): PreviewAnnouncement[] {
  const published = orderedAnnouncements.filter((announcement) => announcement.published);
  const cap = normalizeMaxItems(maxItems ?? null);
  const selected = cap === null ? published : published.slice(0, cap);
  return selected.map(({ title, content }) => ({ title, content }));
}

/**
 * Builds the full sandboxed-iframe document for the preview.
 *
 * @param config - The configuration being previewed.
 * @param announcements - Selected announcement content to render.
 * @returns A complete HTML document string for `iframe.srcdoc`.
 */
export function buildPreviewDocument(
  config: WidgetConfig,
  announcements: readonly PreviewAnnouncement[],
): string {
  const css = buildEffectiveCss(config);
  const markupOptions: FeedMarkupOptions = {
    feedLabel: 'Preview announcements',
    emptyMessage: 'No published announcements yet.',
  };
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
 * Static sample announcements retained as a fallback fixture for contexts that
 * cannot meaningfully load real content (for example a hypothetical unsaved
 * widget). The normal designer passes real, published widget content instead;
 * these samples must not become the primary preview experience.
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
