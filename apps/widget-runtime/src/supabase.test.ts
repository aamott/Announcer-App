/**
 * PostgREST contract tests for the runtime Supabase client: lifecycle and ownership columns
 * are fetched with the widget, and first-served is an idempotent null-only
 * update that touches no other column.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env.js';
import { fetchPublishedAnnouncements, fetchWidget, markFirstServedAt } from './supabase.js';

const env = {
  DEFAULT_CACHE_TTL_SECONDS: '30',
  SUPABASE_URL: 'https://supabase.test',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
} satisfies Env;

function stubFetch(response: { ok: boolean; status?: number; body?: unknown }) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return Response.json(response.body ?? [], {
        status: response.status ?? (response.ok ? 200 : 500),
      });
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchWidget', () => {
  it('selects the subscription and lifecycle columns with the config', async () => {
    const calls = stubFetch({ ok: true, body: [] });
    await fetchWidget(env, 'w1');
    expect(calls[0]?.url).toContain('select=id,owner_id,config,status,deleted_at,first_served_at');
    expect(calls[0]?.url).toContain('subscription:subscriptions!subscriptions_user_id_fkey');
  });

  it('falls back to the legacy projection when lifecycle columns do not exist yet', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL) => {
        calls.push(String(url));
        if (calls.length === 1) {
          return Response.json(
            { code: '42703', message: 'column widgets.status does not exist' },
            { status: 400 },
          );
        }
        return {
          ok: true,
          status: 200,
          json: async () => [{ id: 'w1', owner_id: 'owner-1', config: { themeId: 'default' } }],
        } as Response;
      }),
    );

    const widget = await fetchWidget(env, 'w1');
    expect(widget).toEqual({ id: 'w1', owner_id: 'owner-1', config: { themeId: 'default' } });
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain('select=id,owner_id,config,status,deleted_at,first_served_at');
    expect(calls[1]).toContain('select=id,owner_id,config');
    expect(calls[1]).not.toContain('status');
  });

  it('reads lifecycle metadata separately when the relationship is unavailable', async () => {
    const row = { id: 'w1', owner_id: 'owner-1', status: 'archived' };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ code: 'PGRST200' }, { status: 400 }))
      .mockResolvedValueOnce(Response.json([row]));
    vi.stubGlobal('fetch', fetch);

    expect(await fetchWidget(env, 'w1')).toEqual(row);
    const fallbackUrl = new URL(String(fetch.mock.calls[1]?.[0]));
    expect(fallbackUrl.searchParams.get('select')).toBe(
      'id,owner_id,config,status,deleted_at,first_served_at',
    );
  });

  it('does not retry ordinary PostgREST failures as pre-migration skew', async () => {
    const calls = stubFetch({
      ok: false,
      status: 400,
      body: { code: 'PGRST100', message: ' malformed query' },
    });
    await expect(fetchWidget(env, 'w1')).rejects.toThrow(/fetchWidget failed: 400/);
    expect(calls).toHaveLength(1);
  });
});

describe('fetchPublishedAnnouncements maxItems', () => {
  it('uses the shared normalized positive integer as the PostgREST limit', async () => {
    const calls = stubFetch({ ok: true, body: [] });
    await fetchPublishedAnnouncements(env, 'w1', 3.9);
    expect(calls[0]?.url).toContain('&limit=3');
  });

  it.each([null, 0, 0.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'omits the PostgREST limit for unbounded value %s',
    async (maxItems) => {
      const calls = stubFetch({ ok: true, body: [] });
      await fetchPublishedAnnouncements(env, 'w1', maxItems);
      expect(calls[0]?.url).not.toContain('&limit=');
    },
  );
});

describe('markFirstServedAt', () => {
  it('PATCHes with a null-only filter so concurrent writes are idempotent', async () => {
    const calls = stubFetch({ ok: true });
    await markFirstServedAt(env, 'w1');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.init.method).toBe('PATCH');
    expect(calls[0]?.url).toContain('id=eq.w1');
    expect(calls[0]?.url).toContain('first_served_at=is.null');
    const body = JSON.parse(String(calls[0]?.init.body)) as Record<string, unknown>;
    // Exactly one column is written: the instrumentation timestamp.
    expect(Object.keys(body)).toEqual(['first_served_at']);
    expect(typeof body['first_served_at']).toBe('string');
  });

  it('fails loudly when the write fails (callers decide to swallow)', async () => {
    stubFetch({ ok: false, status: 500 });
    await expect(markFirstServedAt(env, 'w1')).rejects.toThrow(/markFirstServedAt failed: 500/);
  });
});
