import {
  AuthorizationError,
  authorizationErrorRedirect,
  type OAuthHelpers,
} from '@cloudflare/workers-oauth-provider';
import type {
  AgentConnection,
  AgentConnectionsResponse,
  AgentConsentReview,
} from '@announceit/types';
import { z } from 'zod';
import { authenticate } from '../../auth.js';
import { corsHeaders, json } from '../../cors.js';
import { dashboardUrl, type Env } from '../../env.js';
import { pilotBearerHash } from '../pilotCredential.js';
import { agentRpc, revokeConnection } from './store.js';

const consentPath = '/agent/authorize';
const consentTtl = 600;
const intentKey = (id: string) => `agent-intent:${id}`;
const uuid = z.uuid();
const scope = ['mcp'];
const intentSchema = z.object({
  requestUrl: z.string().url(),
  clientName: z.string(),
  callbackHost: z.string(),
});
const decisionSchema = z.discriminatedUnion('decision', [
  z.strictObject({ accountId: uuid, decision: z.literal('deny') }),
  z.strictObject({
    accountId: uuid,
    decision: z.literal('approve'),
    widgetIds: z.array(uuid).min(1).max(10),
    canDraft: z.boolean(),
  }),
]);

export interface OAuthEnv extends Env {
  readonly OAUTH_KV: KVNamespace;
  readonly AGENT_OAUTH_RESOURCE: string;
}

function privateJson(env: Env, origin: string | null, body: unknown, status = 200) {
  const response = json(env, origin, body, status);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export function isLoopbackCallback(redirect: string): boolean {
  const url = URL.parse(redirect);
  return Boolean(
    url &&
    url.protocol === 'http:' &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) &&
    !url.username &&
    !url.password &&
    !url.hash,
  );
}

function redirect(location: string) {
  return new Response(null, {
    status: 302,
    headers: { Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
}

async function beginConsent(req: Request, env: OAuthEnv, oauth: OAuthHelpers): Promise<Response> {
  if (req.method !== 'GET' || req.url.length > 4096)
    return new Response('Invalid authorization request.', { status: 400 });
  try {
    const parsed = await oauth.parseAuthRequest(req);
    if (
      !isLoopbackCallback(parsed.redirectUri) ||
      !parsed.state ||
      parsed.codeChallengeMethod !== 'S256'
    ) {
      return new Response('Open AnnounceIt from a supported local MCP client.', { status: 400 });
    }
    const client = await oauth.lookupClient(parsed.clientId);
    if (!client) return new Response('Reconnect AnnounceIt from your MCP client.', { status: 400 });
    const id = crypto.randomUUID();
    await env.OAUTH_KV.put(
      intentKey(id),
      JSON.stringify({
        requestUrl: req.url,
        clientName: client.clientName?.trim().slice(0, 80) || 'MCP client',
        callbackHost: new URL(parsed.redirectUri).host,
      }),
      { expirationTtl: consentTtl },
    );
    return redirect(`${dashboardUrl(env)}${consentPath}?intent=${id}`);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      if (error.redirectTo && error.redirectUri && isLoopbackCallback(error.redirectUri))
        return redirect(error.redirectTo);
      return new Response('This authorization request is invalid or expired.', { status: 400 });
    }
    throw error;
  }
}

async function smallJson(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let bytes = 0;
  let value = '';
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) return JSON.parse(value + decoder.decode()) as unknown;
      bytes += chunk.value.byteLength;
      if (bytes > 2048) {
        await reader.cancel();
        return null;
      }
      value += decoder.decode(chunk.value, { stream: true });
    }
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

async function handleConsent(
  req: Request,
  env: OAuthEnv,
  oauth: OAuthHelpers,
  id: string,
  user: { id: string; email: string | null },
): Promise<Response> {
  const origin = req.headers.get('Origin');
  const intent = intentSchema.safeParse(await env.OAUTH_KV.get(intentKey(id), 'json'));
  if (!intent.success) {
    return privateJson(
      env,
      origin,
      { error: 'This request expired. Start again in your MCP client.' },
      410,
    );
  }
  const { clientName, callbackHost, requestUrl } = intent.data;
  if (req.method === 'GET') {
    const review: AgentConsentReview = {
      clientName,
      callbackHost,
      accountEmail: user.email ?? '',
      accountId: user.id,
    };
    return privateJson(env, origin, review);
  }
  if (req.method !== 'POST') return privateJson(env, origin, { error: 'Method not allowed.' }, 405);
  const decision = decisionSchema.safeParse(await smallJson(req));
  if (!decision.success)
    return privateJson(env, origin, { error: 'Select which widgets to share and try again.' }, 400);
  if (decision.data.accountId !== user.id) {
    return privateJson(
      env,
      origin,
      { error: 'Your AnnounceIt account changed. Reload to review the request.' },
      409,
    );
  }

  // Only Worker-created, previously validated requests are stored. Re-validate the client and
  // exact callback at decision time so expired client registrations cannot receive codes.
  const parsed = await oauth.parseAuthRequest(new Request(requestUrl));
  if (decision.data.decision === 'deny') {
    await env.OAUTH_KV.delete(intentKey(id));
    return privateJson(env, origin, {
      redirectTo: authorizationErrorRedirect(parsed, 'access_denied'),
    });
  }

  const hash = await pilotBearerHash(crypto.randomUUID() + crypto.randomUUID());
  const issued = await agentRpc<string>(env, 'issue_agent_oauth_connection', {
    p_id: id,
    p_owner: user.id,
    p_name: clientName,
    p_hash: hash,
    p_can_draft: decision.data.canDraft,
    p_widgets: decision.data.widgetIds,
  });
  if (issued !== 'approved') {
    const error =
      issued === 'connection_limit'
        ? 'You have 10 active connections. Disconnect one in Account settings and try again.'
        : 'The request was already used or a selected widget is no longer available. Start again in your MCP client.';
    return privateJson(env, origin, { error }, 409);
  }
  try {
    return privateJson(
      env,
      origin,
      await oauth.completeAuthorization({
        request: parsed,
        userId: user.id,
        metadata: { connection: id },
        scope,
        props: { id, hash },
        revokeExistingGrants: false,
      }),
    );
  } catch (error) {
    await revokeConnection(env, user.id, id);
    throw error;
  }
}

export async function handleAuthorization(req: Request, env: OAuthEnv): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  if (!oauth) return new Response(null, { status: 503 });
  const { pathname } = new URL(req.url);
  if (pathname === '/oauth/authorize') return beginConsent(req, env, oauth);
  const origin = req.headers.get('Origin');
  if (!pathname.startsWith('/agent/')) return new Response(null, { status: 404 });
  if (req.method === 'OPTIONS')
    return new Response(null, { status: 204, headers: corsHeaders(env, origin) });

  try {
    const user = await authenticate(req, env);
    if (!user?.emailConfirmed) {
      return privateJson(env, origin, { error: 'Sign in to a verified AnnounceIt account.' }, 401);
    }
    if (pathname.startsWith('/agent/consents/')) {
      const intent = uuid.safeParse(pathname.slice('/agent/consents/'.length));
      if (intent.success) return await handleConsent(req, env, oauth, intent.data, user);
    }
    if (pathname === '/agent/connections' && req.method === 'GET') {
      const connections = await agentRpc<AgentConnection[]>(env, 'list_agent_oauth_connections', {
        p_owner: user.id,
      });
      const result: AgentConnectionsResponse = { endpoint: env.AGENT_OAUTH_RESOURCE, connections };
      return privateJson(env, origin, result);
    }
    if (pathname.startsWith('/agent/connections/') && req.method === 'DELETE') {
      const id = uuid.safeParse(pathname.slice('/agent/connections/'.length));
      if (id.success) {
        const providerGrant = await revokeConnection(env, user.id, id.data);
        if (providerGrant) {
          // DB revocation takes effect even if the provider's cached state is unavailable.
          await oauth
            .revokeGrant(providerGrant, user.id)
            .catch(() => console.warn('agent_oauth_grant_cleanup'));
        }
        return privateJson(env, origin, { ok: true });
      }
    }
    return privateJson(env, origin, { error: 'Not found.' }, 404);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return privateJson(
        env,
        origin,
        { error: 'This request expired. Start again in your MCP client.' },
        410,
      );
    }
    console.error('agent_oauth_management_failed', { method: req.method });
    return privateJson(
      env,
      origin,
      { error: 'Could not complete the connection request. Try again.' },
      503,
    );
  }
}
