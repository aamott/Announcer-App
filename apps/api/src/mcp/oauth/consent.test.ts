import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authenticate } from '../../auth.js';
import { handleAuthorization, type OAuthEnv } from './consent.js';
import { agentRpc } from './store.js';

vi.mock('../../auth.js', () => ({ authenticate: vi.fn() }));
vi.mock('./store.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./store.js')>()),
  agentRpc: vi.fn(),
  revokeConnection: vi.fn(),
}));
vi.mock('@cloudflare/workers-oauth-provider', () => ({
  AuthorizationError: class extends Error {},
  authorizationErrorRedirect: () => 'http://localhost:9000/callback?error=access_denied',
}));

const owner = '93a2c072-60e2-410f-9634-e6d72749589b';
const intent = 'aeeeeac5-0c13-4ef9-9106-4bd5f4eab1bc';
const widget = '2a4783fa-f076-4732-a1c1-3ed2f877cc21';
const host = 'https://api.example.test';
const dashboard = 'https://dashboard.example.test';
const path = '/agent/consents/' + intent;
const mockAuth = vi.mocked(authenticate);
const rpc = vi.mocked(agentRpc);
const kv = { get: vi.fn(), put: vi.fn(), delete: vi.fn() };
const oauth = {
  parseAuthRequest: vi.fn(),
  lookupClient: vi.fn(),
  completeAuthorization: vi.fn(),
  revokeGrant: vi.fn(),
};
const authRequest = {
  redirectUri: 'http://127.0.0.1:9000/callback',
  state: 'read-client-state',
  codeChallengeMethod: 'S256',
  clientId: 'test-client',
};
const env = {
  OAUTH_PROVIDER: oauth,
  OAUTH_KV: kv,
  AGENT_OAUTH_RESOURCE: host + '/mcp',
  DASHBOARD_URL: dashboard,
  ALLOWED_ORIGINS: dashboard,
} as unknown as OAuthEnv;

function call(pathname: string, method = 'GET', body?: unknown) {
  return handleAuthorization(
    new Request(host + pathname, {
      method,
      headers: { Origin: dashboard, Authorization: 'Bearer dashboard-session' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    env,
  );
}

beforeEach(() => {
  mockAuth.mockResolvedValue({ id: owner, email: 'owner@example.test', emailConfirmed: true });
  oauth.parseAuthRequest.mockResolvedValue(authRequest);
  oauth.revokeGrant.mockResolvedValue(undefined);
  oauth.lookupClient.mockResolvedValue({ clientName: 'Codex' });
  oauth.completeAuthorization.mockResolvedValue({
    redirectTo: authRequest.redirectUri + '?code=sample',
  });
  kv.get.mockResolvedValue({
    requestUrl: host + '/oauth/authorize',
    clientName: 'Codex',
    callbackHost: '127.0.0.1:9000',
  });
});
afterEach(() => vi.resetAllMocks());

describe('browser OAuth consent', () => {
  it('keeps the registered callback and client state server-side during dashboard sign-in', async () => {
    const response = await call('/oauth/authorize?client_id=test-client&state=read-client-state');
    expect(response.status).toBe(302);
    expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(response.headers.get('Location')).toMatch(
      /^https:\/\/dashboard\.example\.test\/agent\/authorize\?intent=[\da-f-]+$/,
    );
    expect(kv.put).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/^agent-intent:/),
      expect.stringContaining('read-client-state'),
      { expirationTtl: 600 },
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it('rejects a non-loopback callback, missing PKCE, and methods other than GET', async () => {
    oauth.parseAuthRequest.mockResolvedValueOnce({
      ...authRequest,
      redirectUri: 'https://unrelated.example/callback',
    });
    expect((await call('/oauth/authorize')).status).toBe(400);
    oauth.parseAuthRequest.mockResolvedValueOnce({
      ...authRequest,
      codeChallengeMethod: undefined,
    });
    expect((await call('/oauth/authorize')).status).toBe(400);
    expect((await call('/oauth/authorize', 'POST')).status).toBe(400);
    expect(kv.put).not.toHaveBeenCalled();
  });

  it('shows the verified account, and handles missing sessions and expired requests', async () => {
    const response = await call(path);
    expect(await response.json()).toEqual({
      accountId: owner,
      accountEmail: 'owner@example.test',
      clientName: 'Codex',
      callbackHost: '127.0.0.1:9000',
    });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect((await call(path, 'OPTIONS')).status).toBe(204);
    mockAuth.mockResolvedValueOnce(null);
    expect((await call(path)).status).toBe(401);
    kv.get.mockResolvedValueOnce(null);
    expect((await call(path)).status).toBe(410);
  });

  it('creates server-validated widget grants once and redirects to the registered client', async () => {
    rpc.mockResolvedValueOnce('approved');
    const body = { accountId: owner, decision: 'approve', widgetIds: [widget], canDraft: true };
    expect(await (await call(path, 'POST', body)).json()).toEqual({
      redirectTo: authRequest.redirectUri + '?code=sample',
    });
    expect(rpc).toHaveBeenCalledExactlyOnceWith(env, 'issue_agent_oauth_connection', {
      p_id: intent,
      p_owner: owner,
      p_name: 'Codex',
      p_widgets: [widget],
      p_can_draft: true,
      p_hash: expect.stringMatching(/^[\da-f]{64}$/),
    });
    expect(oauth.completeAuthorization).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        userId: owner,
        request: authRequest,
        props: { id: intent, hash: expect.any(String) },
      }),
    );
    rpc.mockResolvedValueOnce('used');
    expect((await call(path, 'POST', body)).status).toBe(409);
    expect(oauth.completeAuthorization).toHaveBeenCalledTimes(1);
  });

  it('rejects malformed forms and a changed account, and can deny without granting access', async () => {
    expect((await call(path, 'POST', { padding: 'a'.repeat(2100) })).status).toBe(400);
    expect((await call(path, 'POST', { accountId: widget, decision: 'deny' })).status).toBe(409);
    expect(await (await call(path, 'POST', { accountId: owner, decision: 'deny' })).json()).toEqual(
      {
        redirectTo: 'http://localhost:9000/callback?error=access_denied',
      },
    );
    expect(rpc).not.toHaveBeenCalled();
    expect(oauth.completeAuthorization).not.toHaveBeenCalled();
    expect(kv.delete).toHaveBeenCalledWith('agent-intent:' + intent);
  });

  it('lists the current owner’s connections and revokes a matching provider grant', async () => {
    const { revokeConnection } = await import('./store.js');
    vi.mocked(revokeConnection).mockResolvedValueOnce('provider-grant');
    rpc.mockResolvedValueOnce([]);
    expect(await (await call('/agent/connections')).json()).toEqual({
      endpoint: host + '/mcp',
      connections: [],
    });
    expect(rpc).toHaveBeenCalledWith(env, 'list_agent_oauth_connections', { p_owner: owner });
    expect(await (await call('/agent/connections/' + intent, 'DELETE')).json()).toEqual({
      ok: true,
    });
    expect(revokeConnection).toHaveBeenCalledWith(env, owner, intent);
    expect(oauth.revokeGrant).toHaveBeenCalledWith('provider-grant', owner);
  });

  it('revokes an unused connection if the provider cannot mint a code', async () => {
    const { revokeConnection } = await import('./store.js');
    rpc.mockResolvedValueOnce('approved');
    oauth.completeAuthorization.mockRejectedValueOnce(new Error('provider failed'));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(
        (
          await call(path, 'POST', {
            accountId: owner,
            decision: 'approve',
            widgetIds: [widget],
            canDraft: false,
          })
        ).status,
      ).toBe(503);
      expect(revokeConnection).toHaveBeenCalledWith(env, owner, intent);
    } finally {
      log.mockRestore();
    }
  });
});
