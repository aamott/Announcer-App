/**
 * AnnounceIt API worker (api.announceit.com).
 *
 * Authenticated dashboard API. Phase 1 exposes billing endpoints backed by the
 * verified `@announceit/billing` core + Stripe adapter. Auth uses the caller's
 * Supabase access token (with a dev-only header bypass). Stripe is the billing
 * source of truth.
 */
import type {
  BillingStatus,
  ChangeSubscriptionRequest,
  UpdatePaygRequest,
} from '@announceit/types';
import type { Env } from './env.js';
import { authenticate } from './auth.js';
import { json, corsHeaders } from './cors.js';
import { resolveRoute } from './router.js';
import { buildStatus, changeSubscription, updatePayg, type HandlerError } from './billing.js';

function isError(value: BillingStatus | HandlerError): value is HandlerError {
  return (value as HandlerError).status !== undefined && (value as HandlerError).message !== undefined;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const route = resolveRoute(request.method, url.pathname);

    if (route.kind === 'preflight') {
      return new Response(null, { status: 204, headers: corsHeaders(env, origin) });
    }
    if (route.kind === 'health') {
      return json(env, origin, { ok: true });
    }
    if (route.kind === 'not_found') {
      return json(env, origin, { error: 'not_found' }, 404);
    }

    // All billing routes require authentication.
    const user = await authenticate(request, env);
    if (!user) return json(env, origin, { error: 'unauthorized' }, 401);

    try {
      switch (route.kind) {
        case 'billing_status': {
          return json(env, origin, await buildStatus(env, user.id));
        }
        case 'billing_payg': {
          const body = (await request.json()) as UpdatePaygRequest;
          const result = await updatePayg(env, user.id, body);
          if (isError(result)) return json(env, origin, { error: result.message }, result.status);
          return json(env, origin, result);
        }
        case 'billing_subscription': {
          const body = (await request.json()) as ChangeSubscriptionRequest;
          const result = await changeSubscription(env, user.id, user.email, body);
          if (isError(result)) return json(env, origin, { error: result.message }, result.status);
          return json(env, origin, result);
        }
        default:
          return json(env, origin, { error: 'not_found' }, 404);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'internal_error';
      return json(env, origin, { error: message }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
