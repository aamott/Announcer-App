import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const mode = process.env.VERIFY_AGENT_OAUTH;
const devDb = 'shxvcdyxphabegmtlsuh.supabase.co';
const devApi = 'https://announceit-api-dev.adam-amott-bcb.workers.dev';
const apiOrigin = process.env.AGENT_OAUTH_TEST_ORIGIN ?? devApi;
const db = process.env.SUPABASE_URL ?? '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const anonKey = process.env.SUPABASE_ANON_KEY ?? '';
const redirectUri = 'http://127.0.0.1:57371/callback';
const tokens = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  resource: z.string(),
});

async function dbRequest<T>(path: string, method: string, body?: unknown, accessToken?: string) {
  const response = await fetch(db + path, {
    method,
    headers: {
      apikey: accessToken ? anonKey : serviceKey,
      Authorization: `Bearer ${accessToken ?? serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`${method} ${path} returned ${response.status}`);
  return (await response.json()) as T;
}

function oauthRequest(path: string, method = 'GET', value?: unknown, token?: string) {
  return fetch(apiOrigin + path, {
    method,
    redirect: 'manual',
    headers: {
      ...(value === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(value === undefined ? {} : { body: JSON.stringify(value) }),
  });
}

function exchange(resource: string, fields: Record<string, string>) {
  return fetch(apiOrigin + '/oauth/token', {
    method: 'POST',
    body: new URLSearchParams({ ...fields, resource }),
  });
}

describe.skipIf(mode !== 'local' && mode !== 'deployed')('MCP browser OAuth', () => {
  it('issues a resource-scoped grant and enforces the chosen widgets until revocation', async () => {
    const host = new URL(db).hostname;
    if (
      mode === 'deployed'
        ? host !== devDb || apiOrigin !== devApi
        : host !== '127.0.0.1' || new URL(apiOrigin).hostname !== 'localhost'
    ) {
      throw new Error('Use the dedicated hosted dev or local Worker and database.');
    }
    const users: string[] = [];
    let client: Client | undefined;
    async function createOwner() {
      const email = `agent-oauth-${crypto.randomUUID()}@example.test`;
      const password = `Test-${crypto.randomUUID()}!`;
      const { id } = await dbRequest<{ id: string }>('/auth/v1/admin/users', 'POST', {
        email,
        password,
        email_confirm: true,
      });
      users.push(id);
      const { access_token: access } = await dbRequest<{ access_token: string }>(
        '/auth/v1/token?grant_type=password',
        'POST',
        { email, password },
        anonKey,
      );
      const [widget] = await dbRequest<Array<{ id: string }>>(
        '/rest/v1/widgets',
        'POST',
        {
          owner_id: id,
          name: 'Changelog',
          type: 'blog',
        },
        access,
      );
      if (!widget) throw new Error('Missing widget fixture.');
      return { id, access, widget: widget.id };
    }

    try {
      const resource = apiOrigin + '/mcp';
      const unauthenticated = await oauthRequest('/mcp', 'POST');
      expect(unauthenticated.status).toBe(401);
      expect(unauthenticated.headers.get('WWW-Authenticate')).toContain('resource_metadata=');
      const metadata = await oauthRequest('/.well-known/oauth-protected-resource/mcp');
      expect(await metadata.json()).toMatchObject({ resource });
      const registration = await oauthRequest('/oauth/register', 'POST', {
        client_name: 'OAuth integration test',
        redirect_uris: [redirectUri],
        grant_types: ['authorization_code', 'refresh_token'],
        token_endpoint_auth_method: 'none',
        response_types: ['code'],
      });
      expect(registration.status).toBe(201);
      const { client_id } = z.object({ client_id: z.string() }).parse(await registration.json());
      const verifier = crypto.randomUUID() + crypto.randomUUID();
      const challenge = Buffer.from(
        await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)),
      ).toString('base64url');
      const query = new URLSearchParams({
        client_id,
        response_type: 'code',
        redirect_uri: redirectUri,
        state: 'client-state',
        resource,
        scope: 'mcp',
        code_challenge: challenge,
        code_challenge_method: 'S256',
      });

      const owner = await createOwner();
      const other = await createOwner();
      const start = async () => {
        const response = await oauthRequest('/oauth/authorize?' + query);
        expect(response.status).toBe(302);
        const intent = new URL(response.headers.get('Location') ?? '').searchParams.get('intent');
        expect(intent).toEqual(expect.any(String));
        return '/agent/consents/' + intent;
      };
      const deniedPath = await start();
      const deniedResponse = await oauthRequest(
        deniedPath,
        'POST',
        { accountId: owner.id, decision: 'deny' },
        owner.access,
      );
      expect(((await deniedResponse.json()) as { redirectTo: string }).redirectTo).toContain(
        'error=access_denied',
      );

      const consent = await start();
      expect((await oauthRequest(consent)).status).toBe(401);
      const review = await oauthRequest(consent, 'GET', undefined, owner.access);
      expect(await review.json()).toMatchObject({
        accountId: owner.id,
        clientName: 'OAuth integration test',
      });
      const approve = {
        decision: 'approve',
        accountId: owner.id,
        widgetIds: [owner.widget],
        canDraft: true,
      };
      expect((await oauthRequest(consent, 'POST', approve, other.access)).status).toBe(409);
      expect(
        (
          await oauthRequest(
            consent,
            'POST',
            { ...approve, widgetIds: [other.widget] },
            owner.access,
          )
        ).status,
      ).toBe(409);
      const approved = await oauthRequest(consent, 'POST', approve, owner.access);
      expect(approved.status).toBe(200);
      const callback = new URL(
        z.object({ redirectTo: z.string() }).parse(await approved.json()).redirectTo,
      );
      expect(callback.origin + callback.pathname).toBe(redirectUri);
      expect(callback.searchParams.get('state')).toBe('client-state');
      expect((await oauthRequest(consent, 'POST', approve, owner.access)).status).toBe(409);

      const form = {
        grant_type: 'authorization_code',
        client_id,
        redirect_uri: redirectUri,
        code: callback.searchParams.get('code') ?? '',
        code_verifier: verifier,
      };
      const wrongAudience = await exchange('https://elsewhere.example/mcp', form);
      expect(wrongAudience.status).toBe(400);
      const exchanged = await exchange(resource, form);
      expect(exchanged.status).toBe(200);
      const authorized = tokens.parse(await exchanged.json());
      expect(authorized.resource).toBe(resource);
      expect(
        (await oauthRequest('/billing/status', 'GET', undefined, authorized.access_token)).status,
      ).toBe(401);
      const direct = await fetch(db + '/rest/v1/widgets?select=id', {
        headers: { apikey: anonKey, Authorization: `Bearer ${authorized.access_token}` },
      });
      expect(direct.status).toBe(401);

      client = new Client({ name: 'announceit-oauth-verification', version: '1.0.0' });
      await client.connect(
        new StreamableHTTPClientTransport(new URL(resource), {
          requestInit: { headers: { Authorization: `Bearer ${authorized.access_token}` } },
        }),
      );
      expect(
        (await client.callTool({ name: 'list_widgets', arguments: {} })).structuredContent,
      ).toMatchObject({
        items: [{ id: owner.widget, canDraft: true }],
      });
      expect(
        (await client.callTool({ name: 'get_embed', arguments: { widgetId: other.widget } }))
          .structuredContent,
      ).toMatchObject({ code: 'unavailable' });
      expect(
        (
          await client.callTool({
            name: 'create_draft',
            arguments: {
              widgetId: owner.widget,
              idempotencyKey: crypto.randomUUID(),
              title: 'OAuth draft',
              body: 'Private until reviewed',
            },
          })
        ).structuredContent,
      ).toMatchObject({ state: 'draft' });

      const refresh = await exchange(resource, {
        grant_type: 'refresh_token',
        client_id,
        refresh_token: authorized.refresh_token,
      });
      expect(refresh.status).toBe(200);
      const refreshed = tokens.parse(await refresh.json());
      const connectionPath = '/agent/connections/' + consent.split('/').at(-1);
      await oauthRequest(connectionPath, 'DELETE', undefined, other.access);
      expect((await client.callTool({ name: 'list_widgets', arguments: {} })).isError).not.toBe(
        true,
      );
      const list = await oauthRequest('/agent/connections', 'GET', undefined, owner.access);
      expect(await list.json()).toMatchObject({
        endpoint: resource,
        connections: [{ name: 'OAuth integration test' }],
      });
      expect((await oauthRequest(connectionPath, 'DELETE', undefined, owner.access)).status).toBe(
        200,
      );
      const denied = await oauthRequest(
        '/mcp',
        'POST',
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/call',
          params: { name: 'list_widgets', arguments: {} },
        },
        refreshed.access_token,
      );
      if (denied.status === 200) expect(await denied.text()).toContain('unauthorized');
      else expect(denied.status).toBe(401);
      expect(
        (
          await exchange(resource, {
            grant_type: 'refresh_token',
            client_id,
            refresh_token: refreshed.refresh_token,
          })
        ).status,
      ).toBe(400);
    } finally {
      await client?.close();
      await Promise.all(users.map((id) => dbRequest('/auth/v1/admin/users/' + id, 'DELETE')));
    }
  });
});
