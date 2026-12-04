/** Response helpers: JSON shaping, CORS, and billing-aware cache headers. */
import type { WidgetRestrictedPayload, WidgetRuntimeResponse } from '@announceit/types';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

/**
 * Builds a JSON response for a widget payload with per-visitor browser caching.
 *
 * Cache semantics are load-bearing for billing (see architecture.md):
 *   - `private` — shared/edge caches must NOT store the payload. Every view is
 *     billable, and the runtime can only count requests it actually sees; a
 *     shared cache hit would serve content across visitors with no billing and
 *     could also poison the restricted state across the cap transition.
 *   - `max-age` — within the TTL a repeat page load in the SAME browser is
 *     served from the browser cache and never reaches the worker, so it is
 *     not billable. This is how the spec ("a view is not billable when the
 *     request is entirely satisfied from browser cache") is implemented:
 *     cache-satisfied loads never become requests at all.
 *   - no `stale-while-revalidate` — SWR would serve stale announcements for up
 *     to a day while background revalidations bill for views that rendered
 *     stale content. Freshness matters ("update your site from your phone").
 *
 * @param body - The runtime response (payload or restricted state).
 * @param browserTtlSeconds - Browser cache TTL.
 */
export function jsonResponse(body: WidgetRuntimeResponse, browserTtlSeconds: number): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `private, max-age=${browserTtlSeconds}`,
      ...CORS_HEADERS,
    },
  });
}

/** Restricted-state payload served when an account is at its spending cap. */
export function restrictedPayload(
  widgetId: string,
  restrictedMessage: string | null | undefined,
): WidgetRestrictedPayload {
  // A blank value is deliberately indistinguishable from an absent value:
  // restricted widgets disappear unless the owner explicitly opts into copy.
  const message = restrictedMessage?.trim() || null;
  return {
    widgetId,
    restricted: true,
    message,
  };
}

export function notFound(): Response {
  return new Response(JSON.stringify({ error: 'not_found' }), {
    status: 404,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS },
  });
}

export function preflight(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
