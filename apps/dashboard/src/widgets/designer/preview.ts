/**
 * Pure builder for the client-side widget preview (WP-16).
 *
 * The Designer's preview is rendered inside a SANDBOXED iframe via `srcdoc`, so
 * this module's job is to produce that document as a string from the in-progress
 * {@link WidgetConfig} plus selected announcement content. Content loading and
 * runtime-like selection happen in the routed designer shell; this module stays
 * pure so the rendering transform remains deterministic while editing.
 *
 * Keeping this pure means the "does the preview apply themeId / tokens /
 * customCss?" guarantees are unit-testable without a DOM.
 *
 * The rendered markup mirrors the embed runtime's structure
 * (`.announceit-feed > article > h3 + p`, theme class `announceit-theme-<id>`)
 * so what the user designs matches what the worker serves.
 */
import {
  isWithinScheduleWindow,
  resolveIncludeUpTo,
  type Announcement,
  type WidgetConfig,
  type WidgetType,
} from '@announceit/types';
import {
  buildWidgetMarkup,
  buildEffectiveCss,
  WIDGET_BROWSING_SCRIPT,
  escapeHtml,
  type FeedMarkupOptions,
} from '@announceit/widget-renderer';
import { previewInspectionScript, type PreviewPartId } from './previewInspection.js';

/** Minimal announcement shape the preview needs (title + body). */
export interface PreviewAnnouncement {
  readonly title: string;
  readonly content: string;
}

/** Supported preview viewports; widths simulate the containing device's viewport. */
export type PreviewViewport = 'desktop' | 'tablet' | 'mobile';

/** Device-width simulation in CSS pixels. These are preview facts, not layout tokens. */
export const PREVIEW_WIDTHS: Readonly<Record<PreviewViewport, number>> = {
  desktop: 960,
  tablet: 640,
  mobile: 375,
};

export { buildEffectiveCss } from '@announceit/widget-renderer';

/**
 * Builds the sandboxed preview document for the runtime's restricted state.
 *
 * A restricted payload deliberately contains no renderer CSS or feed markup:
 * the embed either mounts nothing (blank/whitespace-only owner copy) or a plain
 * status node whose text is host-page content. This preview therefore does not
 * apply theme tokens or custom CSS. The message is HTML-escaped exactly once;
 * length/layout remain truthful rather than silently truncating copy the live
 * embed would show.
 */
export function buildRestrictedPreviewDocument(message: string | null | undefined): string {
  const trimmed = message?.trim() ?? '';
  const markup = trimmed
    ? `<p class="announceit-message announceit-message--restricted" role="status">${escapeHtml(trimmed)}</p>`
    : '';

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
</head>
<body>
${markup}
</body>
</html>`;
}

/** An announcement row already ordered by the dashboard data-access layer. */
export type RuntimeOrderedAnnouncement = Pick<
  Announcement,
  'title' | 'content' | 'published' | 'startsAt' | 'endsAt'
>;

/**
 * Selects the announcements the live runtime would serve for the current edit.
 *
 * The dashboard announcement query already applies the runtime ordering
 * (`sort_order ASC`, then `created_at DESC`), so this function deliberately
 * preserves input order instead of reimplementing that ordering. It applies the
 * runtime schedule window before capping the ordered feed. Unsaved announcement-editor drafts are
 * intentionally excluded because they are localStorage editor recovery state,
 * not content the runtime can serve.
 */
export function selectPreviewAnnouncements(
  orderedAnnouncements: readonly RuntimeOrderedAnnouncement[],
  config: Pick<WidgetConfig, 'includeUpTo' | 'maxItems'>,
  now: number,
): PreviewAnnouncement[] {
  const live = orderedAnnouncements.filter(
    ({ published, startsAt, endsAt }) => published && isWithinScheduleWindow(startsAt, endsAt, now),
  );
  const selected = live.slice(0, resolveIncludeUpTo(config));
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
  type: WidgetType = 'announcement',
  options: {
    readonly openEntries?: boolean;
    readonly siteIsDark?: boolean;
    readonly inspectionOrigin?: string;
    readonly inspectedPart?: PreviewPartId | undefined;
  } = {},
): string {
  const { openEntries = false, siteIsDark, inspectionOrigin, inspectedPart } = options;
  const css = buildEffectiveCss(config, type);
  const markupOptions: FeedMarkupOptions = {
    feedLabel: 'Preview announcements',
    emptyMessage: 'No published announcements yet.',
  };
  const markup = buildWidgetMarkup(type, config, announcements, {
    ...markupOptions,
    openEntries: openEntries || Boolean(inspectionOrigin),
  });
  const behaviorScript =
    !inspectionOrigin &&
    (markup.includes('data-announceit-browsing=') ||
      markup.includes('data-announceit-accordion="single"'))
      ? `<script>${WIDGET_BROWSING_SCRIPT};announceitInitBrowsing(document);</script>`
      : '';
  // `customCss` is intentionally previewed through the same sanitizer the
  // runtime uses, but must not be able to terminate this document's style
  // element before the iframe sandbox takes effect.
  const stylesheet = css.replace(/<\/style/gi, '<\\/style');

  const siteTextColor = siteIsDark ? '#f0f2f5' : '#14171c';
  const siteStyles =
    siteIsDark === undefined
      ? ''
      : `body { color: ${siteTextColor}; font-family: Georgia, serif; }`;
  const inspection = inspectionOrigin
    ? `<script>${previewInspectionScript(type, inspectionOrigin, inspectedPart)}</script>`
    : '';
  // Fixed blue on purpose: the highlight must stay high-contrast over any
  // customer theme or simulated page context, light or dark.
  const outline = inspectionOrigin
    ? `[data-announceit-inspection] { cursor: crosshair; }
[data-announceit-hovered]:not([data-announceit-inspected]) {
  outline: 2px dashed #3b5bdb;
  outline-offset: -2px;
  background-color: rgba(59, 91, 219, 0.08);
}
[data-announceit-inspected] {
  outline: 2px solid #3b5bdb;
  outline-offset: -2px;
  box-shadow:
    0 0 0 2px rgba(255, 255, 255, 0.85) inset,
    0 0 0 4px rgba(59, 91, 219, 0.25);
  background-color: rgba(59, 91, 219, 0.14);
}`
    : '';

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>${siteStyles}
${stylesheet}
${outline}</style>
</head>
<body${inspectionOrigin ? ' data-announceit-inspection' : ''}>
${markup}
${behaviorScript}
${inspection}
</body>
</html>`;
}
