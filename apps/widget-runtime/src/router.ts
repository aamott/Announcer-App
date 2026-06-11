/**
 * Pure request routing for the widget runtime. Extracted from the fetch handler
 * so it can be unit-tested without a Workers runtime.
 */
export type RuntimeRoute =
  | { readonly kind: 'preflight' }
  | { readonly kind: 'widget'; readonly widgetId: string }
  | { readonly kind: 'embed'; readonly widgetId: string }
  | { readonly kind: 'not_found' };

/**
 * Resolves a request method + path into a route.
 *
 * Supported paths:
 *   GET /widget/:id        -> JSON runtime payload
 *   GET /embed/:id.js      -> embed loader script
 *
 * @param method - HTTP method.
 * @param pathname - URL pathname.
 */
export function resolveRoute(method: string, pathname: string): RuntimeRoute {
  if (method === 'OPTIONS') return { kind: 'preflight' };

  const widgetMatch = /^\/widget\/([A-Za-z0-9-]+)\/?$/.exec(pathname);
  if (widgetMatch && method === 'GET') {
    return { kind: 'widget', widgetId: widgetMatch[1] as string };
  }

  const embedMatch = /^\/embed\/([A-Za-z0-9-]+)\.js$/.exec(pathname);
  if (embedMatch && method === 'GET') {
    return { kind: 'embed', widgetId: embedMatch[1] as string };
  }

  return { kind: 'not_found' };
}
