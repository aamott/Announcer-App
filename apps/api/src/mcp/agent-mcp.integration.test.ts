import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import worker from '../index.js';
import type { Env } from '../env.js';
import { mintPilotBearer, pilotBearerHash } from './pilotCredential.js';
import { WORKFLOW_URI } from './workflow.js';

const toolData = z.record(z.string(), z.unknown());
const mode = process.env.VERIFY_AGENT_MCP;
const devHost = 'shxvcdyxphabegmtlsuh.supabase.co';
const api = 'https://announceit-api-dev.adam-amott-bcb.workers.dev/mcp';
const runtime = 'https://announceit-widget-runtime-dev.adam-amott-bcb.workers.dev';
const dashboard = 'https://develop.announceit-dashboard.pages.dev';
const db = process.env.SUPABASE_URL ?? '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const anonKey = process.env.SUPABASE_ANON_KEY ?? '';
const secret = process.env.AGENT_MCP_SIGNING_KEY ?? 'local-mcp-integration-test-only-signing-key';
const env: Env = {
  SUPABASE_URL: db,
  SUPABASE_SERVICE_ROLE_KEY: serviceKey,
  SUPABASE_ANON_KEY: anonKey,
  STRIPE_SECRET_KEY: '',
  ALLOWED_ORIGINS: dashboard,
  ALLOW_DEV_AUTH: 'false',
  AGENT_MCP_ENABLED: 'true',
  AGENT_MCP_SIGNING_KEY: secret,
  WIDGET_RUNTIME_URL: runtime,
  AGENT_MCP_RATE_LIMIT: { limit: async () => ({ success: true }) },
};

async function request<T>(
  path: string,
  method: string,
  body?: unknown,
  token?: string,
): Promise<T> {
  const response = await fetch(`${db}${path}`, {
    method,
    headers: {
      apikey: token ? anonKey : serviceKey,
      Authorization: `Bearer ${token ?? serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`${method} ${path} returned ${response.status}.`);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

describe.skipIf(mode !== 'local' && mode !== 'deployed')('MCP hosted draft workflow', () => {
  it('enforces scope and optimistic updates through a real MCP client', async () => {
    const host = new URL(db).hostname;
    if (host !== devHost && (mode === 'deployed' || host !== '127.0.0.1')) {
      throw new Error('MCP verification requires the local or dedicated development project.');
    }
    if (mode === 'deployed' && !process.env.AGENT_MCP_SIGNING_KEY) {
      throw new Error('Set the hosted dev MCP signing key through a private environment file.');
    }

    const users: string[] = [];
    const clients: Client[] = [];
    async function createUser() {
      const email = `mcp-${crypto.randomUUID()}@example.test`;
      const password = `Test-${crypto.randomUUID()}!`;
      const { id } = await request<{ id: string }>('/auth/v1/admin/users', 'POST', {
        email,
        password,
        email_confirm: true,
      });
      users.push(id);
      const { access_token: token } = await request<{ access_token: string }>(
        '/auth/v1/token?grant_type=password',
        'POST',
        { email, password },
        anonKey,
      );
      return { id, token };
    }
    async function issue(owner: string, widget: string, canDraft: boolean) {
      const id = crypto.randomUUID();
      const token = await mintPilotBearer(id, secret);
      await request('/rest/v1/rpc/issue_agent_pilot_connection', 'POST', {
        p_id: id,
        p_owner: owner,
        p_name: 'MCP release editor',
        p_hash: await pilotBearerHash(token),
        p_can_draft: canDraft,
        p_widgets: [widget],
      });
      const client = new Client({ name: 'announceit-verification', version: '1.0.0' });
      clients.push(client);
      await client.connect(
        new StreamableHTTPClientTransport(new URL(api), {
          requestInit: { headers: { Authorization: `Bearer ${token}` } },
          ...(mode === 'local'
            ? { fetch: (input, init) => worker.fetch(new Request(input, init), env) }
            : {}),
        }),
      );
      return { id, client };
    }
    async function createWidget(owner: { id: string; token: string }) {
      const [created] = await request<Array<{ id: string }>>(
        '/rest/v1/widgets',
        'POST',
        {
          owner_id: owner.id,
          name: 'Changelog',
          type: 'blog',
          config: { themeId: 'default', tokens: {}, allowedDomains: ['approved.example'] },
        },
        owner.token,
      );
      if (!created) throw new Error('Expected a widget fixture.');
      return created.id;
    }

    try {
      const owner = await createUser();
      const other = await createUser();
      const widgetId = await createWidget(owner);
      const otherWidget = await createWidget(other);
      const writer = await issue(owner.id, widgetId, true);
      const reader = await issue(owner.id, widgetId, false);
      const call = async (
        name: string,
        args: Record<string, unknown> = {},
        client = writer.client,
      ) => {
        const result = await client.callTool({ name, arguments: args });
        return toolData.parse(result.structuredContent);
      };

      expect(writer.client.getInstructions()).toContain('give the user the reviewUrl');
      expect((await writer.client.readResource({ uri: WORKFLOW_URI })).contents).toHaveLength(1);
      expect(await call('list_widgets', { name: 'changelog' })).toMatchObject({
        items: [{ id: widgetId, canDraft: true }],
      });
      expect(await call('get_embed', { widgetId: otherWidget })).toMatchObject({
        code: 'unavailable',
      });
      expect(await call('get_embed', { widgetId })).toMatchObject({
        html: expect.stringContaining(`${runtime}/embed/${widgetId}.js`),
      });

      const draft = {
        widgetId,
        title: 'Release update',
        body: 'Draft changes',
        idempotencyKey: crypto.randomUUID(),
      };
      expect(await call('create_draft', draft, reader.client)).toMatchObject({ code: 'read_only' });
      const saved = await Promise.all([call('create_draft', draft), call('create_draft', draft)]);
      const id = saved[0]?.['id'];
      expect(id).toEqual(expect.any(String));
      expect(saved[1]?.['id']).toBe(id);
      expect(saved.filter((value) => value?.['replayed'] === true)).toHaveLength(1);
      expect(await call('create_draft', { ...draft, title: 'Changed key payload' })).toMatchObject({
        code: 'conflict',
      });
      expect(await call('list_entries', { widgetId }, reader.client)).toMatchObject({ items: [] });
      expect(await call('get_widget_preview', { widgetId }, reader.client)).toMatchObject({
        snapshot: { widgetId, entries: [{ title: 'New this week' }, {}, {}] },
        reviewUrl: `${dashboard}/widgets/${widgetId}/design`,
      });
      expect(
        await call('get_widget_preview', { widgetId: otherWidget }, reader.client),
      ).toMatchObject({ code: 'unavailable' });
      expect(
        await call('get_widget_preview', { widgetId, publicContent: true }, reader.client),
      ).toMatchObject({ snapshot: { entries: [] } });
      const entry = await call('get_entry', { widgetId, entryId: id });
      expect(entry).toMatchObject({
        state: 'draft',
        body: draft.body,
        reviewUrl: `${dashboard}/content?edit=${String(id)}`,
      });
      expect(
        await request('/rest/v1/usage_events?widget_id=eq.' + widgetId + '&select=id', 'GET'),
      ).toEqual([]);
      const update = {
        widgetId,
        entryId: id,
        expectedVersion: entry?.['version'],
        body: 'Updated draft',
      };
      expect(await call('update_draft', update)).toMatchObject({
        state: 'draft',
        body: update.body,
      });
      expect(await call('update_draft', update)).toMatchObject({ code: 'conflict' });
      const current = await call('get_entry', { widgetId, entryId: id });

      if (mode === 'deployed') {
        // Inspect the deployed embed in an approved browser-origin context.
        const projection = () =>
          fetch(`${runtime}/widget/${widgetId}`, {
            headers: { Origin: 'https://approved.example', Referer: 'https://approved.example/' },
          }).then(async (response) => {
            expect(response.ok).toBe(true);
            return response.text();
          });
        expect(await projection()).not.toContain(update.body);
        await request(
          `/rest/v1/announcements?id=eq.${String(id)}`,
          'PATCH',
          { published: true },
          owner.token,
        );
        expect(await projection()).toContain(update.body);
      } else {
        await request(
          `/rest/v1/announcements?id=eq.${String(id)}`,
          'PATCH',
          { published: true },
          owner.token,
        );
      }
      expect(
        await call('update_draft', { ...update, expectedVersion: current?.['version'] }),
      ).toMatchObject({ code: 'conflict' });
      expect(
        await call('get_widget_preview', { widgetId, publicContent: true }, reader.client),
      ).toMatchObject({ snapshot: { entries: [{ title: draft.title, content: update.body }] } });
      await request('/rest/v1/rpc/revoke_agent_pilot_connection', 'POST', { p_id: writer.id });
      expect(await call('list_widgets')).toMatchObject({ code: 'unauthorized' });
      expect(await call('get_widget_preview', { widgetId })).toMatchObject({
        code: 'unauthorized',
      });
    } finally {
      await Promise.all(clients.map((client) => client.close()));
      await Promise.all(users.map((id) => request(`/auth/v1/admin/users/${id}`, 'DELETE')));
    }
  });
});
