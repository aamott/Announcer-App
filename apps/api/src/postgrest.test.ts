/** Contract tests for the shared API-worker PostgREST plumbing. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env.js';
import { PostgrestError, createPostgrestClient } from './postgrest.js';

const env = {
  SUPABASE_URL: 'https://supabase.test/',
  SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  STRIPE_SECRET_KEY: 'stripe-key',
  ALLOWED_ORIGINS: 'http://localhost:5173',
  PAYG_CENTS_PER_VIEW: '0.05',
  ALLOW_DEV_AUTH: 'false',
} satisfies Env;

function stubFetch(response: { ok: boolean; status?: number; body?: unknown }) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return {
        ok: response.ok,
        status: response.status ?? (response.ok ? 200 : 500),
        json: async () => response.body ?? [],
      } as Response;
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createPostgrestClient', () => {
  it('normalizes the base URL and applies service-role headers', async () => {
    const calls = stubFetch({ ok: true, body: [{ id: 'w1' }] });
    const client = createPostgrestClient(env);

    await expect(client.getRows<{ id: string }>('widgets?select=id', 'getRows')).resolves.toEqual([
      { id: 'w1' },
    ]);
    expect(calls[0]?.url).toBe('https://supabase.test/rest/v1/widgets?select=id');
    expect(calls[0]?.init.headers).toMatchObject({
      apikey: 'service-key',
      Authorization: 'Bearer service-key',
      'Content-Type': 'application/json',
    });
  });

  it('fails loudly with the caller-supplied action and status', async () => {
    stubFetch({ ok: false, status: 503 });
    const client = createPostgrestClient(env);

    await expect(client.getRows('widgets?select=id', 'readWidgets')).rejects.toThrow(
      'readWidgets failed: 503',
    );
  });

  it('carries the response body on failures so callers can map typed DB errors', async () => {
    const body =
      '{"code":"P0001","details":null,"hint":null,' +
      '"message":"tier_limit_exceeded: free plan allows at most 2 widgets"}';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        return {
          ok: false,
          status: 400,
          json: async () => ({}),
          text: async () => body,
        } as Response;
      }),
    );
    const client = createPostgrestClient(env);

    const failure = await client
      .request('widget_collaborators', 'insertCollaborator', { method: 'POST' })
      .catch((err: unknown) => err);
    expect(failure).toBeInstanceOf(PostgrestError);
    expect((failure as PostgrestError).status).toBe(400);
    expect((failure as PostgrestError).body).toBe(body);
    expect((failure as PostgrestError).message).toBe('insertCollaborator failed: 400');
  });

  it('centralizes immutable audit-log insertion', async () => {
    const calls = stubFetch({ ok: true });
    const client = createPostgrestClient(env);

    await client.insertAuditLog({
      widgetId: 'w1',
      actorUserId: 'u1',
      action: 'widget.changed',
      metadata: { from: 'draft', to: 'active' },
    });

    expect(calls[0]?.url).toBe('https://supabase.test/rest/v1/audit_logs');
    expect(calls[0]?.init.method).toBe('POST');
    expect(calls[0]?.init.headers).toMatchObject({ Prefer: 'return=minimal' });
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      widget_id: 'w1',
      actor_user_id: 'u1',
      action: 'widget.changed',
      metadata: { from: 'draft', to: 'active' },
    });
  });
});
