/** CORS handling restricted to the configured dashboard origins. */
import type { Env } from './env.js';

/**
 * Matches an exact origin or a deliberately narrow leading-subdomain wildcard
 * such as `https://*.announceit-dashboard.pages.dev`. The wildcard never matches
 * the bare domain or a suffix lookalike, and scheme/port must still match.
 */
function originMatches(allowedOrigin: string, requestOrigin: string): boolean {
  if (allowedOrigin === requestOrigin) return true;
  if (!allowedOrigin.includes('://*.')) return false;

  try {
    const allowedUrl = new URL(allowedOrigin);
    const requestUrl = new URL(requestOrigin);
    if (requestUrl.origin !== requestOrigin) return false;
    if (!allowedUrl.hostname.startsWith('*.') || allowedUrl.pathname !== '/') return false;
    if (allowedUrl.protocol !== requestUrl.protocol || allowedUrl.port !== requestUrl.port) {
      return false;
    }

    const suffix = allowedUrl.hostname.slice(2);
    return requestUrl.hostname !== suffix && requestUrl.hostname.endsWith(`.${suffix}`);
  } catch {
    return false;
  }
}

function allowOrigin(env: Env, requestOrigin: string | null): string | null {
  const allowed = env.ALLOWED_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (requestOrigin && allowed.some((entry) => originMatches(entry, requestOrigin))) {
    return requestOrigin;
  }
  return allowed[0] ?? null;
}

/** Builds CORS headers for a given request origin. */
export function corsHeaders(env: Env, requestOrigin: string | null): Record<string, string> {
  const origin = allowOrigin(env, requestOrigin);
  return {
    'Access-Control-Allow-Origin': origin ?? 'null',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      env.ALLOW_DEV_AUTH === 'true'
        ? 'Content-Type, Authorization, X-Dev-User-Id'
        : 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

/** JSON response with CORS headers. */
export function json(env: Env, origin: string | null, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...corsHeaders(env, origin) },
  });
}
