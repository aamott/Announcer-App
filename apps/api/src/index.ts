/**
 * AnnounceIt API worker (api.announceit.com).
 *
 * Authenticated dashboard API. Phase 1 exposes billing endpoints backed by the
 * verified `@announceit/billing` core + Stripe adapter. Auth uses the caller's
 * Supabase access token (with a dev-only header bypass). Stripe is the billing
 * source of truth.
 */
import type {
  ChangeSubscriptionRequest,
  ChangeCollaboratorRoleRequest,
  InviteCollaboratorRequest,
  TransferOwnershipRequest,
  RespondToOwnershipRequest,
  CollaboratorsResponse,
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
import { openBillingPortal, startCheckout } from './checkout.js';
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
import { createInvitationStore } from './invitationsStore.js';
import { getOwnershipRequest, requestOwnership, respondToOwnership } from './ownershipRequests.js';
import {
  acceptInvitationByEmail,
  inviteByEmail,
  manageInvitation,
  pendingInvitationForUser,
  respondToInvitation,
  reviewInvitation,
} from './invitations.js';
import { LifecycleError, transitionWidgetLifecycle } from './lifecycle.js';
import { createSupabaseLifecycleStore } from './lifecycleStore.js';
import { createApiEmailDelivery, retryApiEmails } from './email.js';
import { handleStripeWebhook } from './webhook.js';
import { pruneRawWidgetUsage, runPaygBilling } from './payg.js';
import { TombstoneConflictError } from './tombstone.js';
import { saveWidgetCallout } from './callout.js';

function isError(value: object): value is HandlerError {
  return 'message' in value && 'status' in value;
}

class InvalidJsonError extends Error {
  readonly status = 400;
  constructor() {
    super('Invalid JSON request body.');
    this.name = 'InvalidJsonError';
  }
}

class PayloadTooLargeError extends Error {
  readonly status = 413;
  constructor() {
    super('Request body is too large.');
    this.name = 'PayloadTooLargeError';
  }
}

const MAX_JSON_BODY_BYTES = 32 * 1024;

async function readJsonBody<T>(request: Request): Promise<T> {
  // Stream the body with a hard byte cap so a spoofed Content-Length cannot
  // bypass the limit.
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  const reader = request.body?.getReader();
  if (reader) {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_JSON_BODY_BYTES) {
          // A cancel rejection must never mask the 413.
          await reader.cancel().catch(() => undefined);
          throw new PayloadTooLargeError();
        }
        chunks.push(value);
      }
    } catch (err) {
      if (err instanceof PayloadTooLargeError) throw err;
      throw new InvalidJsonError();
    } finally {
      reader.releaseLock();
    }
  }
  let parsed: unknown;
  try {
    const body = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }
    parsed = JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new InvalidJsonError();
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new InvalidJsonError();
  }
  return parsed as T;
}

/** Builds the collaboration handler dependencies from the worker env. */
function collabDeps(env: Env): CollaborationDeps {
  return {
    store: createSupabaseCollaboratorStore(env),
    deliverEmail: createApiEmailDelivery(env),
    dashboardUrl: dashboardUrl(env),
  };
}

function privateJson(env: Env, origin: string | null, body: unknown, status = 200): Response {
  const response = json(env, origin, body, status);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

async function withTokenInvitations(
  env: Env,
  sharing: CollaboratorsResponse,
): Promise<CollaboratorsResponse> {
  if (env.WIDGET_INVITATIONS_ENABLED !== 'true') return sharing;
  const invitations = await createInvitationStore(env).list(sharing.widgetId);
  const collaboratorCount =
    sharing.collaboratorCount + invitations.filter((invite) => invite.state === 'pending').length;
  return {
    ...sharing,
    invitations,
    collaboratorCount,
    canInvite: sharing.collaboratorLimit === null || collaboratorCount < sharing.collaboratorLimit,
  };
}

export default {
  async scheduled(controller, env) {
    if (controller.cron === '17 * * * *' || controller.cron === '47 * * * *') {
      await retryApiEmails(env);
      return;
    }
    await Promise.all([pruneRawWidgetUsage(env), runPaygBilling(env)]);
  },

  async fetch(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const pilotRequest =
      path === '/mcp' &&
      (!env.AGENT_OAUTH_RESOURCE ||
        request.headers.get('Authorization')?.startsWith('Bearer ait_dev_'));
    if (pilotRequest) {
      const { handleMcp } = await import('./mcp/index.js');
      return handleMcp(request, env);
    }
    if (
      path === '/mcp' ||
      path.startsWith('/oauth/') ||
      path.startsWith('/agent/') ||
      path.startsWith('/.well-known/oauth-')
    ) {
      if (!ctx || !env.AGENT_OAUTH_RESOURCE) return new Response(null, { status: 404 });
      const { handleAgentOAuth } = await import('./mcp/oauth/index.js');
      return handleAgentOAuth(request, env, ctx);
    }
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

    const invitationRoute =
      route.kind === 'invitation_review' ||
      route.kind === 'invitation_accept' ||
      route.kind === 'invitation_decline';
    const invitationsEnabled = env.WIDGET_INVITATIONS_ENABLED === 'true';
    try {
      if (invitationRoute) {
        if (!invitationsEnabled)
          return privateJson(env, origin, { code: 'invitation_not_available' }, 404);
        const user = await authenticate(request, env);
        if (route.kind === 'invitation_review') {
          return privateJson(env, origin, await reviewInvitation(env, route.token, user));
        }
        const accept = route.kind === 'invitation_accept';
        if (!accept) {
          const body = await readJsonBody<{ confirmed?: unknown }>(request);
          if (body.confirmed !== true) {
            return privateJson(
              env,
              origin,
              { error: 'Confirm before declining the invitation.' },
              400,
            );
          }
        }
        return privateJson(env, origin, await respondToInvitation(env, route.token, user, accept));
      }

      // All other routes require authentication.
      const user = await authenticate(request, env);
      if (!user) return json(env, origin, { error: 'unauthorized' }, 401);
      // Supabase issues tokens to unverified accounts; every privileged route
      // requires a verified email — but a pending `new_email` change must not
      // lock out an already-verified account. `=== false` spares the
      // ALLOW_DEV_AUTH test path where emailVerified is undefined.
      if (user.emailVerified === false) {
        return json(env, origin, { error: 'email_not_verified' }, 403);
      }

      switch (route.kind) {
        case 'billing_status': {
          return json(env, origin, await buildStatus(env, user.id));
        }
        case 'billing_payg': {
          const body = await readJsonBody<UpdatePaygRequest>(request);
          const result = await updatePayg(env, user.id, body);
          if (isError(result)) return json(env, origin, { error: result.message }, result.status);
          return json(env, origin, result);
        }
        case 'billing_subscription': {
          const body = await readJsonBody<ChangeSubscriptionRequest>(request);
          const result = await changeSubscription(env, user.id, body);
          if (isError(result)) return json(env, origin, { error: result.message }, result.status);
          return json(env, origin, result);
        }
        case 'billing_checkout': {
          const body = await readJsonBody<ChangeSubscriptionRequest>(request);
          const result = await startCheckout(env, user.id, body);
          if (isError(result)) return json(env, origin, { error: result.message }, result.status);
          return json(env, origin, result);
        }
        case 'billing_portal': {
          const result = await openBillingPortal(env, user.id);
          if (isError(result)) return json(env, origin, { error: result.message }, result.status);
          return json(env, origin, result);
        }
        case 'collaborators_list': {
          return json(
            env,
            origin,
            await withTokenInvitations(
              env,
              await listCollaborators(collabDeps(env), user.id, route.widgetId),
            ),
          );
        }
        case 'widget_membership': {
          const membership = await getMembership(collabDeps(env), user.id, route.widgetId);
          if (invitationsEnabled && !membership.role) {
            const invite = await pendingInvitationForUser(env, user, route.widgetId);
            if (invite)
              return json(env, origin, { ...membership, pending: true, role: invite.role });
          }
          return json(env, origin, membership);
        }
        case 'collaborator_invite': {
          const body = await readJsonBody<InviteCollaboratorRequest>(request);
          if (invitationsEnabled) {
            await inviteByEmail(env, user.id, route.widgetId, body);
            return json(
              env,
              origin,
              await withTokenInvitations(
                env,
                await listCollaborators(collabDeps(env), user.id, route.widgetId),
              ),
            );
          }
          return json(
            env,
            origin,
            await inviteCollaborator(collabDeps(env), user.id, route.widgetId, body),
          );
        }
        case 'invitation_manage': {
          if (!invitationsEnabled)
            return privateJson(env, origin, { code: 'invitation_not_available' }, 404);
          const role =
            route.action === 'role'
              ? (await readJsonBody<{ role?: unknown }>(request)).role
              : undefined;
          const result = await manageInvitation(
            env,
            user.id,
            route.widgetId,
            route.invitationId,
            route.action,
            role,
          );
          return privateJson(
            env,
            origin,
            route.action === 'link'
              ? result
              : await withTokenInvitations(
                  env,
                  await listCollaborators(collabDeps(env), user.id, route.widgetId),
                ),
          );
        }
        case 'collaborator_role': {
          const body = await readJsonBody<ChangeCollaboratorRoleRequest>(request);
          return json(
            env,
            origin,
            await withTokenInvitations(
              env,
              await changeCollaboratorRole(
                collabDeps(env),
                user.id,
                route.widgetId,
                route.userId,
                body.role,
              ),
            ),
          );
        }
        case 'collaborator_remove': {
          return json(
            env,
            origin,
            await withTokenInvitations(
              env,
              await removeCollaborator(collabDeps(env), user.id, route.widgetId, route.userId),
            ),
          );
        }
        case 'collaborator_accept': {
          if (invitationsEnabled && (await acceptInvitationByEmail(env, user, route.widgetId))) {
            return json(env, origin, { accepted: true });
          }
          return json(env, origin, await acceptInvite(collabDeps(env), user.id, route.widgetId));
        }
        case 'ownership_transfer': {
          const body = await readJsonBody<TransferOwnershipRequest>(request);
          if (invitationsEnabled) {
            return privateJson(
              env,
              origin,
              await requestOwnership(env, user.id, route.widgetId, body),
            );
          }
          return json(
            env,
            origin,
            await transferOwnership(collabDeps(env), user.id, route.widgetId, body),
          );
        }
        case 'ownership_review': {
          return privateJson(
            env,
            origin,
            invitationsEnabled ? await getOwnershipRequest(env, user.id, route.widgetId) : null,
          );
        }
        case 'ownership_respond': {
          if (!invitationsEnabled)
            return privateJson(
              env,
              origin,
              { error: 'This ownership request is unavailable.' },
              404,
            );
          const body = await readJsonBody<RespondToOwnershipRequest>(request);
          return privateJson(
            env,
            origin,
            await respondToOwnership(env, user.id, route.widgetId, body),
          );
        }
        case 'widget_callout': {
          const result = await saveWidgetCallout(
            env,
            route.widgetId,
            user.id,
            await readJsonBody(request),
          );
          return privateJson(env, origin, result.body, result.status);
        }
        case 'widget_lifecycle': {
          const body = await readJsonBody<WidgetLifecycleRequest>(request);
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
          const q = url.searchParams.get('q') ?? '';
          return json(env, origin, await lookupAdmin(env, user.id, q));
        }
        default:
          return json(env, origin, { error: 'not_found' }, 404);
      }
    } catch (err) {
      if (
        (invitationRoute || route.kind === 'invitation_manage') &&
        err instanceof CollaborationError
      ) {
        return privateJson(env, origin, { error: err.message, code: err.code }, err.status);
      }
      // Handler-level failures carry an HTTP status; everything else is a 500.
      if (
        err instanceof InvalidJsonError ||
        err instanceof PayloadTooLargeError ||
        err instanceof CollaborationError ||
        err instanceof LifecycleError ||
        err instanceof TombstoneConflictError ||
        err instanceof AdminError
      ) {
        const body =
          err instanceof CollaborationError && err.code
            ? { error: err.message, code: err.code }
            : { error: err.message };
        return json(env, origin, body, err.status);
      }
      // Never leak internal error details (Supabase/Stripe internals, SQL, keys)
      // to clients. Log them server-side; return a generic error instead.
      console.error('Unhandled API error', err);
      return json(env, origin, { error: 'internal_error' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
