/**
 * AnnounceIt widget runtime (Cloudflare Worker) — widgets.announceit.com.
 *
 * Responsibilities (architecture.md): serve widget content, edge caching,
 * usage tracking, permission/billing validation. This is the SPINE: routing,
 * response contracts, caching headers, restricted-state handling, and the embed
 * loader are in place. WP-12 wires real Supabase reads + usage persistence and
 * WP-15 adds fraud guards.
 */
import { normalizeEmbedDomain, RENDERED_WIDGET_PAYLOAD_VERSION } from '@announceit/types';
import type { Env } from './env.js';
import { resolveRoute } from './router.js';
import {
  internalError,
  jsonResponse,
  MAX_CACHE_TTL_SECONDS,
  notFound,
  preflight,
  restrictedPayload,
  unavailablePayload,
} from './responses.js';
import {
  buildWidgetRuntimePayload,
  loadWidgetServingState,
  recordBillableView,
  recordFirstServed,
} from './data.js';
import { embedScript } from './embed.js';
import { FraudGuard, signalFromRequest } from './fraud.js';
import { evaluateWidgetSpending } from './billing-guard.js';
import { logBillingOperation } from './billing-telemetry.js';
import { loadCachedWidgetContent } from './content-cache.js';

// Per-isolate fraud guard (WP-15). Best-effort in-memory rate state; serving-cap
// enforcement remains the authoritative billing protection. See `fraud.ts`.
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

function approvedEmbed(request: Request, domains: readonly string[]): boolean {
  const source = request.headers.get('Origin') ?? request.headers.get('Referer');
  // A sandboxed browser sends Origin: null; keep it distinct from a missing header.
  if (!source?.includes('://')) return false;
  const domain = normalizeEmbedDomain(source);
  return domain !== null && domains.includes(domain);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const route = resolveRoute(request.method, url.pathname);
    const parsedTtl = Number.parseInt(env.DEFAULT_CACHE_TTL_SECONDS ?? '30', 10);
    const defaultTtl =
      Number.isFinite(parsedTtl) && parsedTtl > 0 ? Math.min(parsedTtl, MAX_CACHE_TTL_SECONDS) : 30;

    try {
      switch (route.kind) {
        case 'preflight':
          return preflight();

        case 'widget': {
          const format =
            url.searchParams.get('v') === RENDERED_WIDGET_PAYLOAD_VERSION ? 'rendered' : 'legacy';
          const result = await loadWidgetServingState(env, route.widgetId);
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

          const domains = result.widget.config.allowedDomains ?? [];
          const hasDomains = !Array.isArray(domains) || domains.length > 0;
          const websiteApproved =
            hasDomains && Array.isArray(domains) && approvedEmbed(request, domains);
          if (hasDomains && !websiteApproved) {
            return jsonResponse(
              unavailablePayload(route.widgetId, 'unapproved-site'),
              0,
              'no-store',
            );
          }

          // WP-15: the included-view allowance (while PAYG is inactive) and the
          // owner-set spending cap are independent billing protections. If either
          // boundary is reached, serve the restricted state and do NOT count a view.
          // Fails open (serves content) when billing data is unavailable.
          const billingStartedAt = performance.now();
          const serving = await evaluateWidgetSpending(
            env,
            result.widget.owner_id,
            result.widget.owner?.subscription,
            websiteApproved,
          );
          let billingOutcome: 'allowed' | 'restricted' | 'fail_open' = 'fail_open';
          if (serving) billingOutcome = serving.canServe ? 'allowed' : 'restricted';
          logBillingOperation('billing_read', billingOutcome, billingStartedAt, format);
          // First-served instrumentation is shared by both active serve paths:
          // normal content and the restricted active payload. It is out-of-band,
          // idempotent, and requires the browser-embed origin signal; direct
          // API/curl hits do not count. For normal content it is scheduled only
          // after the payload builds successfully — a failed content load is not
          // evidence of a working installation.
          const scheduleFirstServed = () => {
            if (result.firstServedAt === null && appearsEmbedBrowserOriginated(request)) {
              ctx.waitUntil(recordFirstServed(env, result.widget.id, null));
            }
          };
          if (serving && !serving.canServe) {
            scheduleFirstServed();
            return jsonResponse(
              restrictedPayload(route.widgetId, result.widget.config.restrictedMessage),
              defaultTtl,
            );
          }

          // Billing allows content (or failed open): only now pay the
          // announcement query + rendering cost for a serve visitors can see.
          const payload = await loadCachedWidgetContent(url.origin, env, ctx, result.widget, () =>
            buildWidgetRuntimePayload(env, result.widget, defaultTtl),
          );
          scheduleFirstServed();

          // WP-15: screen the view for fraud (rapid repeats, spikes, bot signatures)
          // before it counts as billable. Recording is out-of-band so it never
          // delays the response. Note: browser-cache-satisfied repeat loads never
          // reach this worker (payload is `Cache-Control: private, max-age`), so
          // every request that arrives and is served IS a billable candidate —
          // see `responses.ts` for why shared/edge caching must stay off.
          const decision = fraudGuard.guard(signalFromRequest(request, result.widget.id));
          if (decision.billable) {
            const usageStartedAt = performance.now();
            ctx.waitUntil(
              recordBillableView(env, result.widget.id, {
                billable: true,
                ownerId: result.widget.owner_id,
                ...(serving?.paygCycleId ? { paygCycleId: serving.paygCycleId } : {}),
              }).then(
                () => logBillingOperation('usage_write', 'ok', usageStartedAt),
                () => logBillingOperation('usage_write', 'failed', usageStartedAt),
              ),
            );
          }
          // Both versions reuse the same content snapshot and its capped TTL.
          const { widgetId, rendered, cacheTtlSeconds } = payload;
          const body = format === 'rendered' ? { widgetId, rendered, cacheTtlSeconds } : payload;
          return jsonResponse(body, cacheTtlSeconds);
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
    } catch (error) {
      // Never leak internal error details (Supabase URLs/errors) to visitors.
      console.error('[AnnounceIt] unhandled runtime error', error);
      return internalError();
    }
  },
} satisfies ExportedHandler<Env>;
