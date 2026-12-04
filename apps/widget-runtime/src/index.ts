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
import {
  jsonResponse,
  notFound,
  preflight,
  restrictedPayload,
  unavailablePayload,
} from './responses.js';
import { loadWidgetRuntimeState, recordBillableView, recordFirstServed } from './data.js';
import { embedScript } from './embed.js';
import { FraudGuard, signalFromRequest } from './fraud.js';
import { evaluateWidgetSpending } from './billing-guard.js';

// Per-isolate fraud guard (WP-15). Best-effort in-memory rate state; the spending
// cap is the authoritative billing protection. See `fraud.ts`.
const fraudGuard = new FraudGuard();

/**
 * Best-effort signal that a payload request came from the embed loader in a
 * browser, rather than a direct curl/API hit.
 *
 * The positive requirement is a cross-origin `Origin` or `Referer` — the
 * embed's payload fetch is initiated from the customer site, not from the
 * widget-runtime host. When browser fetch metadata is present it must also be
 * consistent with a CORS loader fetch (`mode=cors`, `dest=empty`), which keeps
 * ordinary cross-site navigations from counting in modern browsers. These
 * headers are spoofable, so this is factual onboarding evidence only — never a
 * security or billing authorization boundary.
 */
export function appearsEmbedBrowserOriginated(request: Request): boolean {
  const runtimeHost = new URL(request.url).host;
  const crossSiteSignal = [request.headers.get('origin'), request.headers.get('referer')].some(
    (value) => {
      if (!value || value === 'null') return false;
      try {
        return new URL(value).host !== runtimeHost;
      } catch {
        return false;
      }
    },
  );
  if (!crossSiteSignal) return false;

  const fetchMode = request.headers.get('sec-fetch-mode');
  if (fetchMode && fetchMode !== 'cors') return false;
  const fetchDest = request.headers.get('sec-fetch-dest');
  if (fetchDest && fetchDest !== 'empty') return false;
  return true;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const route = resolveRoute(request.method, url.pathname);
    const defaultTtl = Number.parseInt(env.DEFAULT_CACHE_TTL_SECONDS ?? '30', 10) || 30;

    switch (route.kind) {
      case 'preflight':
        return preflight();

      case 'widget': {
        const result = await loadWidgetRuntimeState(env, route.widgetId, defaultTtl);
        if (result.kind === 'missing') return notFound();

        // Lifecycle-unavailable widgets (draft/archived/soft-deleted) are NEVER
        // billable: no usage event, no billing evaluation, no first-served
        // instrumentation — an unavailable response does not prove a working
        // installation. The payload is deliberately generic (see responses.ts).
        if (result.kind === 'unavailable') {
          // Lifecycle state can change at any moment, and an unavailable response
          // carries no reusable content value. Do not let browser/shared caches
          // pin a draft/archive/delete transition in place.
          return jsonResponse(
            unavailablePayload(route.widgetId, result.state),
            defaultTtl,
            'no-store',
          );
        }

        const { payload } = result;
        const firstServedEvidence = appearsEmbedBrowserOriginated(request);

        // WP-15: spending cap is the PRIMARY billing protection. If the owner is
        // at/over their cap, serve the restricted state and do NOT count a view.
        // Fails open (serves content) when billing data is unavailable.
        const spending = await evaluateWidgetSpending(env, route.widgetId);
        if (spending && !spending.canServe) {
          // A restricted ACTIVE payload still verifies a browser-embed serve
          // when the request carries the embed-origin signal (but is never a
          // billable view). Direct API/curl hits do not count.
          if (firstServedEvidence) {
            ctx.waitUntil(recordFirstServed(env, route.widgetId, result.firstServedAt));
          }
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
        // First-served instrumentation: a served active payload plus a
        // browser-embed origin signal verifies that the embed path was served.
        // Out-of-band + idempotent; never delays or breaks the visitor response.
        if (firstServedEvidence) {
          ctx.waitUntil(recordFirstServed(env, route.widgetId, result.firstServedAt));
        }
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
