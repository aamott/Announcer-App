import {
  OAuthError,
  OAuthProvider,
  type OAuthProviderOptions,
} from '@cloudflare/workers-oauth-provider';
import { z } from 'zod';
import type { Env } from '../../env.js';
import { serveMcp } from '../index.js';
import { handleAuthorization, isLoopbackCallback, type OAuthEnv } from './consent.js';
import { validateGrant } from './store.js';

const credentialProps = z.object({ id: z.uuid(), hash: z.string().regex(/^[\da-f]{64}$/) });
const registration = z.object({ redirect_uris: z.array(z.string()).min(1).max(4) });

function options(env: OAuthEnv): OAuthProviderOptions<OAuthEnv> {
  return {
    apiRoute: '/mcp',
    apiHandler: {
      async fetch(request, workerEnv, ctx) {
        const credential = credentialProps.safeParse(ctx.props);
        return credential.success
          ? serveMcp(request, workerEnv, credential.data)
          : new Response(null, { status: 401 });
      },
    },
    defaultHandler: { fetch: handleAuthorization },
    authorizeEndpoint: '/oauth/authorize',
    tokenEndpoint: '/oauth/token',
    clientRegistrationEndpoint: '/oauth/register',
    clientIdMetadataDocumentEnabled: false,
    scopesSupported: ['mcp'],
    requiredScopes: ['mcp'],
    resourceMetadata: { resource: env.AGENT_OAUTH_RESOURCE, resource_name: 'AnnounceIt' },
    accessTokenTTL: 3600,
    refreshTokenTTL: 30 * 86_400,
    clientRegistrationCallback({ clientMetadata }) {
      const redirects = registration.safeParse(clientMetadata);
      if (!redirects.success || !redirects.data.redirect_uris.every(isLoopbackCallback)) {
        return { description: 'Use the loopback redirect URI from your local MCP client.' };
      }
    },
    async tokenExchangeCallback({ env: workerEnv, props, grantId }) {
      const credential = credentialProps.safeParse(props);
      if (!credential.success || !(await validateGrant(workerEnv, credential.data, grantId))) {
        throw new OAuthError('invalid_grant', {
          description: 'Reconnect AnnounceIt and approve the widgets to use.',
        });
      }
    },
    onError({ internal }) {
      // The provider's diagnostic detail may contain client-supplied information.
      console.info('agent_oauth_error', { reason: internal.reason });
    },
  };
}

export async function handleAgentOAuth(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const { OAUTH_KV, AGENT_OAUTH_RESOURCE, AGENT_MCP_RATE_LIMIT } = env;
  if (
    env.AGENT_MCP_ENABLED !== 'true' ||
    !OAUTH_KV ||
    !AGENT_OAUTH_RESOURCE ||
    !AGENT_MCP_RATE_LIMIT
  ) {
    return new Response(null, { status: 404 });
  }
  const url = new URL(request.url);
  if (url.origin !== new URL(AGENT_OAUTH_RESOURCE).origin)
    return new Response(null, { status: 404 });
  // Reject bursts of signed-in traffic and token guesses before invoking the KV-backed provider.
  if (
    url.pathname.startsWith('/oauth/') ||
    (url.pathname === '/mcp' && request.headers.has('Authorization'))
  ) {
    const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
    if (!(await AGENT_MCP_RATE_LIMIT.limit({ key: `oauth:${ip}` })).success) {
      return new Response(null, { status: 429, headers: { 'Retry-After': '60' } });
    }
  }
  const providerEnv = { ...env, OAUTH_KV, AGENT_OAUTH_RESOURCE };
  return new OAuthProvider(options(providerEnv)).fetch(request, providerEnv, ctx);
}
