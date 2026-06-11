/** Response helpers: JSON shaping, CORS, and stale-while-revalidate caching. */
import type { WidgetRestrictedPayload, WidgetRuntimeResponse } from '@announceit/types';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

/**
 * Builds a JSON response for a widget payload with edge SWR + browser caching.
 *
 * @param body - The runtime response (payload or restricted state).
 * @param browserTtlSeconds - Browser cache TTL; edge uses SWR around it.
 */
export function jsonResponse(body: WidgetRuntimeResponse, browserTtlSeconds: number): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      // Edge cache with stale-while-revalidate (08_INFRASTRUCTURE.MD).
      'Cache-Control': `public, max-age=${browserTtlSeconds}, stale-while-revalidate=86400`,
      ...CORS_HEADERS,
    },
  });
}

/** Restricted-state payload served when an account is at its spending cap. */
export function restrictedPayload(widgetId: string): WidgetRestrictedPayload {
  return {
    widgetId,
    restricted: true,
    message: 'Announcements temporarily unavailable.',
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
