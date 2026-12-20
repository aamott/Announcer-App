/** Response helpers: JSON shaping, CORS, and billing-aware cache headers. */
import type {
  WidgetRestrictedPayload,
  WidgetRuntimeResponse,
  WidgetUnavailablePayload,
} from '@announceit/types';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export const CACHE_EXPIRY_HEADER = 'AnnounceIt-Cache-Expires';

/**
 * Hard ceiling on the first-paint localStorage/browser TTL the server can
 * grant — enforced when writing `AnnounceIt-Cache-Expires` and again when the
 * embed loader reads a cached entry (a poisoned far-future `exp` is ignored).
 */
export const MAX_CACHE_TTL_SECONDS = 300;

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
export function jsonResponse(
  body: WidgetRuntimeResponse,
  browserTtlSeconds: number,
  cacheControl?: string,
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': cacheControl ?? `private, max-age=${browserTtlSeconds}`,
    Vary: 'Origin, Referer',
    ...CORS_HEADERS,
  });
  if (!cacheControl && 'rendered' in body && browserTtlSeconds > 0) {
    headers.set(CACHE_EXPIRY_HEADER, String(Date.now() + browserTtlSeconds * 1_000));
    headers.set('Access-Control-Expose-Headers', CACHE_EXPIRY_HEADER);
  }
  return new Response(JSON.stringify(body), {
    status: 200,
    headers,
  });
}

/** Restricted-state payload served when an account reaches a serving cap. */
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

/**
 * Lifecycle-unavailable payload for draft/archived/soft-deleted widgets.
 *
 * The contract is deliberately generic: `state` is only a visitor-facing
 * rendering hint ('empty' renders nothing; 'unavailable' renders a generic
 * notice) and never reveals whether the widget was archived vs deleted, nor
 * any billing/internal lifecycle detail.
 */
export function unavailablePayload(
  widgetId: string,
  state: WidgetUnavailablePayload['state'],
): WidgetUnavailablePayload {
  return { widgetId, unavailable: true, state };
}

function errorJson(
  status: number,
  error: string,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

export function notFound(): Response {
  return errorJson(404, 'not_found');
}

export function internalError(): Response {
  return errorJson(500, 'internal_error', { 'Cache-Control': 'no-store' });
}

export function preflight(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
