/**
 * Embed-snippet generation for the Widgets feature (WP-07).
 *
 * The snippet is the single block a user pastes into their site. It targets the
 * widget-runtime worker's loader route (`GET /embed/:id.js`, see
 * `apps/widget-runtime/src/router.ts`) and a mount element keyed by
 * `data-announceit="<id>"`, which the loader in `embed.ts` selects.
 */

/** Production fallback origin; overridable via `VITE_WIDGET_RUNTIME_URL`. */
const DEFAULT_RUNTIME_ORIGIN = 'https://widgets.announceit.com';

function trimTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return value.slice(0, end);
}

/**
 * Resolves the widget-runtime origin, trimming any trailing slash so paths
 * concatenate cleanly.
 */
export function widgetRuntimeOrigin(): string {
  const configured = import.meta.env.VITE_WIDGET_RUNTIME_URL?.trim();
  const origin = configured && configured.length > 0 ? configured : DEFAULT_RUNTIME_ORIGIN;
  return trimTrailingSlashes(origin);
}

/**
 * Builds the copy-paste embed snippet for a widget.
 *
 * @param widgetId - The widget's id.
 * @param origin - Runtime origin (defaults to {@link widgetRuntimeOrigin}).
 * @returns An HTML snippet: a mount `<div>` plus the async loader `<script>`.
 */
export function buildEmbedSnippet(
  widgetId: string,
  origin: string = widgetRuntimeOrigin(),
): string {
  const base = trimTrailingSlashes(origin);
  return [
    '<!-- AnnounceIt widget -->',
    `<div data-announceit="${widgetId}"></div>`,
    `<script src="${base}/embed/${widgetId}.js" async></script>`,
  ].join('\n');
}
