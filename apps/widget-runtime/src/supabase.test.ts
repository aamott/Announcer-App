/**
 * PostgREST contract tests for the runtime Supabase client: lifecycle and ownership columns
 * are fetched with the widget, and first-served is an idempotent null-only
 * update that touches no other column.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env.js';
import {
  fetchPublishedAnnouncements,
  fetchWidget,
  insertUsageEvent,
  markFirstServedAt,
} from './supabase.js';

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

const WIDGET_ID = '10000000-0000-0000-0000-000000000001';

describe('fetchWidget', () => {
  it('selects the subscription and lifecycle columns with the config', async () => {
    const calls = stubFetch({ ok: true, body: [] });
    await fetchWidget(env, WIDGET_ID);
    expect(calls[0]?.url).toContain(
      'select=id,owner_id,type,config,status,deleted_at,first_served_at',
    );
    expect(calls[0]?.url).toContain('subscription:subscriptions!subscriptions_user_id_fkey');
  });

  it.each([
    'A0EEBC99-9C0B-4EF8-BB6D-6BB9BD380A11',
    'a0eebc999c0b4ef8bb6d6bb9bd380a11',
    'a0ee-bc99-9c0b-4ef8-bb6d-6bb9-bd38-0a11',
  ])('passes supported PostgreSQL UUID format %s through to the database', async (widgetId) => {
    const calls = stubFetch({ ok: true });
    await fetchWidget(env, widgetId);
    expect(calls[0]?.url).toContain(`id=eq.${widgetId}`);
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
          json: async () => [
            { id: WIDGET_ID, owner_id: 'owner-1', config: { themeId: 'default' } },
          ],
        } as Response;
      }),
    );

    const widget = await fetchWidget(env, WIDGET_ID);
    expect(widget).toEqual({ id: WIDGET_ID, owner_id: 'owner-1', config: { themeId: 'default' } });
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain('select=id,owner_id,type,config,status,deleted_at,first_served_at');
    expect(calls[1]).toContain('select=id,owner_id,type,config');
    expect(calls[1]).not.toContain('status');
  });

  it('reads lifecycle metadata separately when the relationship is unavailable', async () => {
    const row = { id: WIDGET_ID, owner_id: 'owner-1', status: 'archived' };
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ code: 'PGRST200' }, { status: 400 }))
      .mockResolvedValueOnce(Response.json([row]));
    vi.stubGlobal('fetch', fetch);

    expect(await fetchWidget(env, WIDGET_ID)).toEqual(row);
    const fallbackUrl = new URL(String(fetch.mock.calls[1]?.[0]));
    expect(fallbackUrl.searchParams.get('select')).toBe(
      'id,owner_id,type,config,status,deleted_at,first_served_at',
    );
  });

  it('does not retry ordinary PostgREST failures as pre-migration skew', async () => {
    const calls = stubFetch({
      ok: false,
      status: 400,
      body: { code: 'PGRST100', message: ' malformed query' },
    });
    await expect(fetchWidget(env, WIDGET_ID)).rejects.toThrow(/fetchWidget failed: 400/);
    expect(calls).toHaveLength(1);
  });
});

describe('fetchPublishedAnnouncements maxItems', () => {
  it('passes the shared normalized integer to the public feed RPC', async () => {
    const calls = stubFetch({ ok: true, body: [] });
    await fetchPublishedAnnouncements(env, 'w1', 3.9);
    expect(calls[0]?.url).toContain('/rpc/list_widget_public_announcements');
    expect(JSON.parse(String(calls[0]?.init.body))).toMatchObject({
      p_limit: 3,
      p_widget_id: 'w1',
    });
  });

  it.each([null, 0, 0.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'uses the default PostgREST limit for legacy or invalid value %s',
    async (maxItems) => {
      const calls = stubFetch({ ok: true, body: [] });
      await fetchPublishedAnnouncements(env, 'w1', maxItems);
      expect(JSON.parse(String(calls[0]?.init.body))).toMatchObject({ p_limit: 15 });
    },
  );

  it('uses the default limit when no cap is provided and clamps to 25', async () => {
    const defaultCalls = stubFetch({ ok: true, body: [] });
    await fetchPublishedAnnouncements(env, 'w1');
    expect(JSON.parse(String(defaultCalls[0]?.init.body))).toMatchObject({ p_limit: 15 });

    const cappedCalls = stubFetch({ ok: true, body: [] });
    await fetchPublishedAnnouncements(env, 'w1', 100);
    expect(JSON.parse(String(cappedCalls[0]?.init.body))).toMatchObject({ p_limit: 25 });
  });

  it('falls back to a schedule-filtered query when the serving RPC is not deployed', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        calls.push({ url: String(url), init: init ?? {} });
        return calls.length === 1 ? new Response(null, { status: 404 }) : Response.json([]);
      }),
    );

    await fetchPublishedAnnouncements(env, 'w1', 4);

    expect(calls).toHaveLength(2);
    expect(calls[1]?.url).toContain('published=eq.true');
    expect(calls[1]?.url).toContain('starts_at.is.null');
    expect(calls[1]?.url).toContain('&limit=4');
  });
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

describe('insertUsageEvent during migration rollout', () => {
  it('retries the legacy body only when an added attribution column is missing', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ code: 'PGRST204' }, { status: 400 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetch);
    await insertUsageEvent(env, WIDGET_ID, 1, 'owner');
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toHaveProperty(
      'billing_owner_id',
      'owner',
    );
    expect(JSON.parse(String(fetch.mock.calls[1]?.[1]?.body))).toEqual({
      widget_id: WIDGET_ID,
      view_count: 1,
    });
  });

  it('never drops a PAYG cycle from a rejected usage event', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ code: 'PGRST204' }, { status: 400 }));
    vi.stubGlobal('fetch', fetch);
    await expect(insertUsageEvent(env, WIDGET_ID, 1, 'owner', 'cycle')).rejects.toThrow('400');
    expect(fetch).toHaveBeenCalledOnce();
  });
});
