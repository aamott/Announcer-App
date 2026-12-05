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
  ChangeCollaboratorRoleRequest,
  InviteCollaboratorRequest,
  TransferOwnershipRequest,
  UpdatePaygRequest,
  WidgetLifecycleRequest,
} from '@announceit/types';
import type { Env } from './env.js';
import { AdminError, lookupAdmin } from './admin.js';
import { authenticate } from './auth.js';
import { dashboardUrl } from './env.js';
import { json, corsHeaders } from './cors.js';
import { resolveRoute } from './router.js';
import { buildStatus, changeSubscription, updatePayg, type HandlerError } from './billing.js';
import {
  CollaborationError,
  acceptInvite,
  changeCollaboratorRole,
  getMembership,
  inviteCollaborator,
  listCollaborators,
  removeCollaborator,
  transferOwnership,
  type CollaborationDeps,
} from './collaborators.js';
import { createSupabaseCollaboratorStore } from './collaboratorsStore.js';
import { LifecycleError, transitionWidgetLifecycle } from './lifecycle.js';
import { createSupabaseLifecycleStore } from './lifecycleStore.js';
import { createApiEmailService } from './email.js';
import { handleStripeWebhook } from './webhook.js';
import { TombstoneConflictError } from './tombstone.js';

function isError(value: BillingStatus | HandlerError): value is HandlerError {
  return (
    (value as HandlerError).status !== undefined && (value as HandlerError).message !== undefined
  );
}

/** Builds the collaboration handler dependencies from the worker env. */
function collabDeps(env: Env): CollaborationDeps {
  return {
    store: createSupabaseCollaboratorStore(env),
    email: createApiEmailService(env),
    dashboardUrl: dashboardUrl(env),
  };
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

    // Stripe webhook: unauthenticated (Stripe is the caller) but every payload is
    // HMAC-signature-verified inside the handler. Must run before JWT auth.
    if (route.kind === 'billing_webhook') {
      const result = await handleStripeWebhook(request, env);
      return json(env, origin, result.body, result.status);
    }

    // All other routes require authentication.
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
        case 'collaborators_list': {
          return json(
            env,
            origin,
            await listCollaborators(collabDeps(env), user.id, route.widgetId),
          );
        }
        case 'widget_membership': {
          return json(env, origin, await getMembership(collabDeps(env), user.id, route.widgetId));
        }
        case 'collaborator_invite': {
          const body = (await request.json()) as InviteCollaboratorRequest;
          return json(
            env,
            origin,
            await inviteCollaborator(collabDeps(env), user.id, route.widgetId, body),
          );
        }
        case 'collaborator_role': {
          const body = (await request.json()) as ChangeCollaboratorRoleRequest;
          return json(
            env,
            origin,
            await changeCollaboratorRole(
              collabDeps(env),
              user.id,
              route.widgetId,
              route.userId,
              body.role,
            ),
          );
        }
        case 'collaborator_remove': {
          return json(
            env,
            origin,
            await removeCollaborator(collabDeps(env), user.id, route.widgetId, route.userId),
          );
        }
        case 'collaborator_accept': {
          return json(env, origin, await acceptInvite(collabDeps(env), user.id, route.widgetId));
        }
        case 'ownership_transfer': {
          const body = (await request.json()) as TransferOwnershipRequest;
          return json(
            env,
            origin,
            await transferOwnership(collabDeps(env), user.id, route.widgetId, body),
          );
        }
        case 'widget_lifecycle': {
          const body = (await request.json()) as WidgetLifecycleRequest;
          return json(
            env,
            origin,
            await transitionWidgetLifecycle(
              { store: createSupabaseLifecycleStore(env) },
              user.id,
              route.widgetId,
              body,
            ),
          );
        }
        case 'admin_lookup': {
          const q = new URL(request.url).searchParams.get('q') ?? '';
          return json(env, origin, await lookupAdmin(env, user.id, q));
        }
        default:
          return json(env, origin, { error: 'not_found' }, 404);
      }
    } catch (err) {
      // Handler-level failures carry an HTTP status; everything else is a 500.
      if (err instanceof CollaborationError) {
        return json(env, origin, { error: err.message }, err.status);
      }
      if (err instanceof LifecycleError) {
        return json(env, origin, { error: err.message }, err.status);
      }
      if (err instanceof TombstoneConflictError) {
        return json(env, origin, { error: err.message }, err.status);
      }
      if (err instanceof AdminError) {
        return json(env, origin, { error: err.message }, err.status);
      }
      // Never leak internal error details (Supabase/Stripe internals, SQL, keys)
      // to clients. Log them server-side; return a generic error instead.
      console.error('Unhandled API error', err);
      return json(env, origin, { error: 'internal_error' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
