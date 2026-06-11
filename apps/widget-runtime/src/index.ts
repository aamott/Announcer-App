/**
 * AnnounceIt widget runtime (Cloudflare Worker) — widgets.announceit.com.
 *
 * Responsibilities (01_ARCHITECTURE.MD): serve widget content, edge caching,
 * usage tracking, permission/billing validation. This is the SPINE: routing,
 * response contracts, caching headers, restricted-state handling, and the embed
 * loader are in place. WP-12 wires real Supabase reads + usage persistence and
 * WP-15 adds fraud guards.
 */
import type { Env } from './env.js';
import { resolveRoute } from './router.js';
import { jsonResponse, notFound, preflight } from './responses.js';
import { loadWidgetPayload, recordBillableView } from './data.js';
import { embedScript } from './embed.js';

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const route = resolveRoute(request.method, url.pathname);
    const defaultTtl = Number.parseInt(env.DEFAULT_CACHE_TTL_SECONDS ?? '30', 10) || 30;

    switch (route.kind) {
      case 'preflight':
        return preflight();

      case 'widget': {
        const payload = await loadWidgetPayload(env, route.widgetId, defaultTtl);
        if (!payload) return notFound();
        // A billable view requires successful delivery; record out-of-band so it
        // never delays the response (and never blocks on cache hits per spec).
        ctx.waitUntil(recordBillableView(env, route.widgetId));
        return jsonResponse(payload, payload.cacheTtlSeconds);
      }

      case 'embed': {
        const script = embedScript(route.widgetId, url.origin);
        return new Response(script, {
          status: 200,
          headers: {
            'Content-Type': 'application/javascript; charset=utf-8',
            'Cache-Control': `public, max-age=${defaultTtl}, stale-while-revalidate=86400`,
            'Access-Control-Allow-Origin': '*',
          },
        });
      }

      case 'not_found':
      default:
        return notFound();
    }
  },
} satisfies ExportedHandler<Env>;
