import type {
  OAuthProviderOptions,
  TokenExchangeCallbackOptions,
} from '@cloudflare/workers-oauth-provider';
import { afterEach, expect, it, vi } from 'vitest';
import { serveMcp } from '../index.js';
import { handleAgentOAuth } from './index.js';
import type { OAuthEnv } from './consent.js';
import { validateGrant } from './store.js';

const provider = vi.hoisted(() => ({
  options: undefined as OAuthProviderOptions<OAuthEnv> | undefined,
  fetch: vi.fn(),
}));
vi.mock('@cloudflare/workers-oauth-provider', () => ({
  OAuthProvider: class {
    constructor(options: OAuthProviderOptions<OAuthEnv>) {
      provider.options = options;
    }
    fetch = provider.fetch;
  },
  OAuthError: class extends Error {
    constructor(readonly code: string) {
      super(code);
    }
  },
  AuthorizationError: class extends Error {},
  authorizationErrorRedirect: vi.fn(),
}));
vi.mock('../index.js', () => ({ serveMcp: vi.fn() }));
vi.mock('./store.js', () => ({ validateGrant: vi.fn() }));

const host = 'https://api.example.test';
const credential = { id: '8a3d437f-950c-497f-954b-9e54499d61b9', hash: 'a'.repeat(64) };
const limit = vi.fn(async () => ({ success: true }));
const env: OAuthEnv = {
  SUPABASE_URL: 'https://db.example.test',
  SUPABASE_ANON_KEY: 'unit-test-anon',
  SUPABASE_SERVICE_ROLE_KEY: 'unit-test-service',
  STRIPE_SECRET_KEY: '',
  ALLOWED_ORIGINS: host,
  ALLOW_DEV_AUTH: 'false',
  AGENT_MCP_ENABLED: 'true',
  AGENT_OAUTH_RESOURCE: host + '/mcp',
  AGENT_MCP_RATE_LIMIT: { limit },
  OAUTH_KV: {} as KVNamespace,
};
const ctx = {} as ExecutionContext;
afterEach(() => {
  vi.clearAllMocks();
  provider.options = undefined;
});

it('gates OAuth by environment and constrains its canonical resource', async () => {
  const request = new Request(host + '/oauth/token', { method: 'POST' });
  expect(
    (await handleAgentOAuth(request, { ...env, AGENT_MCP_ENABLED: 'false' }, ctx)).status,
  ).toBe(404);
  expect(
    (await handleAgentOAuth(new Request('https://wrong.example.test/oauth/token'), env, ctx))
      .status,
  ).toBe(404);
  limit.mockResolvedValueOnce({ success: false });
  const limited = await handleAgentOAuth(request, env, ctx);
  expect(limited.status).toBe(429);
  expect(limited.headers.get('Retry-After')).toBe('60');
  expect(provider.fetch).not.toHaveBeenCalled();

  provider.fetch.mockResolvedValueOnce(new Response(null, { status: 200 }));
  expect((await handleAgentOAuth(request, env, ctx)).status).toBe(200);
  expect(provider.options).toMatchObject({
    apiRoute: '/mcp',
    authorizeEndpoint: '/oauth/authorize',
    tokenEndpoint: '/oauth/token',
    resourceMetadata: { resource: host + '/mcp' },
    requiredScopes: ['mcp'],
  });
});

it('allows only native callbacks and revalidates the stored connection on exchange', async () => {
  const request = new Request(host + '/oauth/token', { method: 'POST' });
  provider.fetch.mockResolvedValueOnce(new Response(null, { status: 200 }));
  await handleAgentOAuth(request, env, ctx);
  const config = provider.options;
  if (!config?.clientRegistrationCallback || !config.tokenExchangeCallback)
    throw new Error('Missing OAuth callbacks.');

  expect(
    await config.clientRegistrationCallback({
      request,
      clientMetadata: {
        redirect_uris: ['http://localhost:3000/callback', 'http://127.0.0.1:3001/callback'],
      },
    }),
  ).toBeUndefined();
  expect(
    await config.clientRegistrationCallback({
      request,
      clientMetadata: {
        redirect_uris: ['http://localhost.example.test:3000/callback'],
      },
    }),
  ).toMatchObject({ description: expect.stringContaining('loopback') });
  expect(await config.clientRegistrationCallback({ request, clientMetadata: {} })).toBeDefined();

  const exchange = {
    env,
    props: credential,
    grantId: 'provider-grant',
  } as TokenExchangeCallbackOptions<OAuthEnv>;
  vi.mocked(validateGrant).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  await expect(config.tokenExchangeCallback(exchange)).resolves.toBeUndefined();
  expect(validateGrant).toHaveBeenCalledWith(env, credential, 'provider-grant');
  await expect(config.tokenExchangeCallback(exchange)).rejects.toMatchObject({
    code: 'invalid_grant',
  });
  await expect(config.tokenExchangeCallback({ ...exchange, props: {} })).rejects.toMatchObject({
    code: 'invalid_grant',
  });
  expect(validateGrant).toHaveBeenCalledTimes(2);
});

it('passes only provider-validated connection properties to the MCP tool handler', async () => {
  const request = new Request(host + '/mcp', { method: 'POST' });
  provider.fetch.mockResolvedValueOnce(new Response(null, { status: 200 }));
  await handleAgentOAuth(request, env, ctx);
  const handler = provider.options?.apiHandler;
  if (!handler || typeof handler === 'function') throw new Error('Missing MCP OAuth handler.');
  const incoming = request as Parameters<typeof handler.fetch>[0];
  expect((await handler.fetch(incoming, env, ctx)).status).toBe(401);
  expect(serveMcp).not.toHaveBeenCalled();
  vi.mocked(serveMcp).mockResolvedValueOnce(new Response(null, { status: 202 }));
  const validated = { props: credential } as ExecutionContext;
  expect((await handler.fetch(incoming, env, validated)).status).toBe(202);
  expect(serveMcp).toHaveBeenCalledExactlyOnceWith(request, env, credential);
});
