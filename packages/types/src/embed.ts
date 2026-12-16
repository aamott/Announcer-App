/** The same public snippet is used by the dashboard and management integrations. */
export function buildWidgetEmbedSnippet(widgetId: string, runtimeOrigin: string): string {
  let end = runtimeOrigin.length;
  while (end > 0 && runtimeOrigin[end - 1] === '/') end -= 1;
  const origin = runtimeOrigin.slice(0, end);
  return [
    '<!-- AnnounceIt widget -->',
    `<div data-announceit="${widgetId}"></div>`,
    `<script src="${origin}/embed/${widgetId}.js" async></script>`,
  ].join('\n');
}
