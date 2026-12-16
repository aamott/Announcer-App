import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../index.js';
import type { Env } from '../env.js';
import { mintPilotBearer, pilotBearerHash } from './pilotCredential.js';
import { WORKFLOW_URI } from './workflow.js';

const connection = '468dfcab-b930-4ea6-a9d4-503058d86238';
const widgetId = 'bdabaf03-708d-4f8a-ae06-4f7387a45bbb';
const entryId = '2406d55a-564a-4906-88a7-f7b30c55df26';
const secret = 'private-test-signing-key-exceeds-32-bytes';
const rateLimit = vi.fn(async () => ({ success: true }));
const env: Env = {
  AGENT_MCP_ENABLED: 'true',
  AGENT_MCP_SIGNING_KEY: secret,
  AGENT_MCP_RATE_LIMIT: { limit: rateLimit },
  SUPABASE_URL: 'https://database.example',
  SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
  STRIPE_SECRET_KEY: 'unused',
  ALLOWED_ORIGINS: 'https://dashboard.example',
  ALLOW_DEV_AUTH: 'false',
  WIDGET_RUNTIME_URL: 'https://widgets.example',
};
const token = await mintPilotBearer(connection, secret);
const url = 'https://api.example/mcp';
const database = vi.fn<typeof fetch>();

afterEach(() => {
  vi.unstubAllGlobals();
  rateLimit.mockClear();
  database.mockReset();
});

function request(method: string, params: object = {}, headers?: HeadersInit) {
  return new Request(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json',
      'MCP-Protocol-Version': '2025-11-25',
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
}

function call(name: string, args: object) {
  return worker.fetch(request('tools/call', { name, arguments: args }), env);
}

describe('AnnounceIt MCP pilot', () => {
  it('blocks disabled, invalidly signed, cross-origin, oversized and rate-limited requests', async () => {
    vi.stubGlobal('fetch', database);
    const ping = request('ping');
    expect((await worker.fetch(ping, { ...env, AGENT_MCP_ENABLED: 'false' })).status).toBe(404);
    expect(
      (
        await worker.fetch(ping, {
          ...env,
          AGENT_MCP_SIGNING_KEY: 'another-long-secret-exceeding-32-bytes',
        })
      ).status,
    ).toBe(401);
    expect(
      (await worker.fetch(request('ping', {}, { Origin: 'https://other.example' }), env)).status,
    ).toBe(403);
    expect((await worker.fetch(request('ping', { padding: ' '.repeat(17000) }), env)).status).toBe(
      413,
    );
    rateLimit.mockResolvedValueOnce({ success: false });
    const limited = await worker.fetch(ping, env);
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBe('60');
    expect(database).not.toHaveBeenCalled();
  });

  it('teaches clients the workflow without querying customer data', async () => {
    vi.stubGlobal('fetch', database);
    const initialized = await worker.fetch(
      request('initialize', {
        protocolVersion: '2025-11-25',
        capabilities: {},
        clientInfo: { name: 'test', version: '1.0' },
      }),
      env,
    );
    expect(initialized.headers.get('Cache-Control')).toBe('no-store');
    expect(await initialized.json()).toMatchObject({
      result: {
        instructions: expect.stringContaining('give the user the reviewUrl'),
        capabilities: { tools: {}, prompts: {}, resources: {} },
      },
    });

    const list = await worker.fetch(request('tools/list'), env);
    const {
      result: { tools },
    } = (await list.json()) as {
      result: {
        tools: Array<{ name: string; annotations: object; inputSchema: { required?: string[] } }>;
      };
    };
    expect(tools.map(({ name }) => name)).toEqual([
      'list_widgets',
      'get_embed',
      'get_widget_preview',
      'list_entries',
      'get_entry',
      'create_draft',
      'update_draft',
    ]);
    expect(tools[0]?.annotations).toMatchObject({ readOnlyHint: true });
    expect(tools.find(({ name }) => name === 'create_draft')?.inputSchema.required).toEqual([
      'widgetId',
      'title',
      'body',
      'idempotencyKey',
    ]);
    const guide = await worker.fetch(request('resources/read', { uri: WORKFLOW_URI }), env);
    expect(await guide.json()).toMatchObject({
      result: {
        contents: [{ uri: WORKFLOW_URI, text: expect.stringContaining('approved websites') }],
      },
    });
    const prompt = await worker.fetch(
      request('prompts/get', { name: 'site_widget_workflow' }),
      env,
    );
    expect(await prompt.json()).toMatchObject({
      result: {
        messages: [{ role: 'user', content: { text: expect.stringContaining('idempotencyKey') } }],
      },
    });
    expect(database).not.toHaveBeenCalled();
  });

  it('exports a scoped design in a single management read with sample content by default', async () => {
    vi.stubGlobal('fetch', database);
    database.mockResolvedValueOnce(
      Response.json({
        widgetId,
        widgetType: 'faq',
        config: { themeId: 'midnight', tokens: {}, customCss: null },
        entries: [],
      }),
    );
    const preview = await call('get_widget_preview', { widgetId });
    expect(await preview.json()).toMatchObject({
      result: {
        structuredContent: {
          snapshot: {
            widgetId,
            widgetType: 'faq',
            config: { themeId: 'midnight' },
            entries: expect.arrayContaining([expect.objectContaining({ title: 'New this week' })]),
          },
          viewerUrl: expect.stringMatching(
            /^https:\/\/dashboard\.example\/widget-preview-v\d+\.js$/,
          ),
          reviewUrl: `https://dashboard.example/widgets/${widgetId}/design`,
        },
      },
    });
    expect(database).toHaveBeenCalledExactlyOnceWith(
      'https://database.example/rest/v1/rpc/get_agent_widget_design_preview',
      expect.objectContaining({
        body: JSON.stringify({
          p_connection: connection,
          p_hash: await pilotBearerHash(token),
          p_widget_id: widgetId,
          p_public_content: false,
        }),
      }),
    );
  });

  it('uses one authorized RPC per tool call and returns environment-specific links and cursors', async () => {
    vi.stubGlobal('fetch', database);
    database.mockResolvedValueOnce(Response.json({ status: 'active', widgetId }));
    const embed = await call('get_embed', { widgetId });

    expect(await embed.json()).toMatchObject({
      result: {
        structuredContent: {
          html: expect.stringContaining(`https://widgets.example/embed/${widgetId}.js`),
          installUrl: `https://dashboard.example/widgets/${widgetId}/setup`,
        },
      },
    });
    expect(database).toHaveBeenCalledExactlyOnceWith(
      'https://database.example/rest/v1/rpc/run_agent_mcp_tool',
      expect.objectContaining({
        body: JSON.stringify({
          p_connection: connection,
          p_hash: await pilotBearerHash(token),
          p_operation: 'get_embed',
          p_input: { widgetId },
        }),
      }),
    );

    const idempotencyKey = crypto.randomUUID();
    database.mockResolvedValueOnce(Response.json({ id: entryId, state: 'draft' }));
    const draft = await call('create_draft', {
      widgetId,
      title: 'Update',
      body: 'A draft',
      idempotencyKey,
    });
    expect(await draft.json()).toMatchObject({
      result: {
        structuredContent: {
          reviewUrl: `https://dashboard.example/content?edit=${entryId}`,
          state: 'draft',
        },
      },
    });

    const items = Array.from({ length: 11 }, () => ({ id: crypto.randomUUID() }));
    database.mockResolvedValueOnce(Response.json({ items }));
    const page = await call('list_widgets', {});
    expect(await page.json()).toMatchObject({
      result: { structuredContent: { items: items.slice(0, 10), nextCursor: items[9] } },
    });
  });

  it('validates writes before the database and surfaces safe, actionable errors', async () => {
    vi.stubGlobal('fetch', database);
    const invalid = await call('update_draft', {
      widgetId,
      entryId,
      expectedVersion: crypto.randomUUID(),
    });
    expect(await invalid.json()).toMatchObject({ result: { isError: true } });
    expect(database).not.toHaveBeenCalled();

    database.mockResolvedValueOnce(Response.json({ code: 'conflict' }));
    const conflict = await call('update_draft', {
      widgetId,
      entryId,
      expectedVersion: crypto.randomUUID(),
      body: 'Updated',
    });
    expect(await conflict.json()).toMatchObject({
      result: {
        isError: true,
        structuredContent: { code: 'conflict', message: expect.stringContaining('Fetch') },
      },
    });

    const debug = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      database.mockResolvedValueOnce(new Response('upstream secret diagnosis', { status: 500 }));
      const failed = await call('get_embed', { widgetId });
      expect(JSON.stringify(await failed.json())).not.toContain('upstream secret diagnosis');
      expect(debug).toHaveBeenCalledWith(
        'agent_mcp_tool',
        expect.objectContaining({ outcome: 'error' }),
      );
    } finally {
      debug.mockRestore();
    }
  });
});
