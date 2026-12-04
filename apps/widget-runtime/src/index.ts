/**
 * AnnounceIt widget runtime (Cloudflare Worker) — widgets.announceit.com.
 *
 * Responsibilities (architecture.md): serve widget content, edge caching,
 * usage tracking, permission/billing validation. This is the SPINE: routing,
 * response contracts, caching headers, restricted-state handling, and the embed
 * loader are in place. WP-12 wires real Supabase reads + usage persistence and
 * WP-15 adds fraud guards.
 */
import type { Env } from './env.js';
import { resolveRoute } from './router.js';
import { jsonResponse, notFound, preflight, restrictedPayload } from './responses.js';
import { loadWidgetPayload, recordBillableView } from './data.js';
import { embedScript } from './embed.js';
import { FraudGuard, signalFromRequest } from './fraud.js';
import { evaluateWidgetSpending } from './billing-guard.js';

// Per-isolate fraud guard (WP-15). Best-effort in-memory rate state; the spending
// cap is the authoritative billing protection. See `fraud.ts`.
const fraudGuard = new FraudGuard();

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

        // WP-15: spending cap is the PRIMARY billing protection. If the owner is
        // at/over their cap, serve the restricted state and do NOT count a view.
        // Fails open (serves content) when billing data is unavailable.
        const spending = await evaluateWidgetSpending(env, route.widgetId);
        if (spending && !spending.canServe) {
          return jsonResponse(
            restrictedPayload(route.widgetId, payload.config.restrictedMessage),
            payload.cacheTtlSeconds,
          );
        }

        // WP-15: screen the view for fraud (rapid repeats, spikes, bot signatures)
        // before it counts as billable. Recording is out-of-band so it never
        // delays the response. Note: browser-cache-satisfied repeat loads never
        // reach this worker (payload is `Cache-Control: private, max-age`), so
        // every request that arrives and is served IS a billable candidate —
        // see `responses.ts` for why shared/edge caching must stay off.
        const decision = fraudGuard.guard(signalFromRequest(request, route.widgetId));
        ctx.waitUntil(recordBillableView(env, route.widgetId, decision));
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
