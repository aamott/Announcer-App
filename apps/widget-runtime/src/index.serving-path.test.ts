/**
 * Offline serving-path integration test: routing, data loading, billing, and
 * payload construction run together against a scripted PostgREST boundary.
 * These tests pin the cost contract that motivated the serving refactor: the
 * widget row is read once, and restricted widgets never fetch/render content.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from './index.js';
import type { Env } from './env.js';

const env = {
  DEFAULT_CACHE_TTL_SECONDS: '30',
  SUPABASE_URL: 'https://db.test',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  PAYG_CENTS_PER_VIEW: '0.05',
} satisfies Env;

const CONFIG = {
  themeId: 'default',
  tokens: {},
  customCss: null,
  maxItems: null,
  restrictedMessage: 'Temporarily unavailable',
};

interface ScriptedFetch {
  readonly urls: string[];
  readonly methods: string[];
}

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body } as unknown as Response;
}

/** Scripts the minimum successful PostgREST responses for an active widget serve. */
function stubServingPath(options: { readonly viewCount: number }): ScriptedFetch {
  const urls: string[] = [];
  const methods: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      urls.push(url);
      methods.push(init?.method ?? 'GET');
      if (init?.method === 'POST' && url.includes('/usage_events')) return jsonResponse({});
      if (url.includes('/widgets?id=eq.')) {
        return jsonResponse([
          {
            id: 'w1',
            owner_id: 'owner-1',
            config: CONFIG,
            status: 'active',
            deleted_at: null,
            first_served_at: '2026-01-01T00:00:00.000Z',
          },
        ]);
      }
      if (url.includes('/subscriptions?')) {
        return jsonResponse([
          {
            tier: 'free',
            status: 'active',
            payg_enabled: false,
            spending_cap_cents: null,
            current_period_start: '2026-06-01T00:00:00.000Z',
          },
        ]);
      }
      if (url.includes('/widgets?owner_id=eq.')) return jsonResponse([{ id: 'w1' }]);
      if (url.includes('/usage_events?')) return jsonResponse([{ view_count: options.viewCount }]);
      if (url.includes('/announcements?')) return jsonResponse([]);
      throw new Error(`unscripted fetch: ${url}`);
    }),
  );
  return { urls, methods };
}

function ctx() {
  const pending: Promise<unknown>[] = [];
  return {
    pending,
    waitUntil(promise: Promise<unknown>) {
      pending.push(promise);
    },
  } as unknown as ExecutionContext & { pending: Promise<unknown>[] };
}

afterEach(() => vi.unstubAllGlobals());

describe('widget serving path PostgREST cost', () => {
  it('reads the widget once before a normal content serve', async () => {
    const scripted = stubServingPath({ viewCount: 0 });
    const context = ctx();
    const res = await worker.fetch(new Request('https://widgets.test/widget/w1'), env, context);
    await Promise.all(context.pending);

    expect(res.status).toBe(200);
    expect((await res.json()) as Record<string, unknown>).toMatchObject({
      widgetId: 'w1',
      announcements: [],
    });
    const getUrls = scripted.urls.filter((_, index) => scripted.methods[index] === 'GET');
    expect(getUrls.filter((url) => url.includes('/widgets?id=eq.'))).toHaveLength(1);
    expect(getUrls.filter((url) => url.includes('/widgets?owner_id=eq.'))).toHaveLength(1);
    expect(getUrls.filter((url) => url.includes('/subscriptions?'))).toHaveLength(1);
    expect(getUrls.filter((url) => url.includes('/usage_events?'))).toHaveLength(1);
    expect(getUrls.filter((url) => url.includes('/announcements?'))).toHaveLength(1);
  });

  it('skips announcement loading entirely for a restricted serve', async () => {
    const scripted = stubServingPath({ viewCount: 10_000 });
    const res = await worker.fetch(new Request('https://widgets.test/widget/w1'), env, ctx());

    expect(res.status).toBe(200);
    expect((await res.json()) as Record<string, unknown>).toMatchObject({
      widgetId: 'w1',
      restricted: true,
      message: 'Temporarily unavailable',
    });
    expect(scripted.urls.some((url) => url.includes('/announcements?'))).toBe(false);
    expect(scripted.methods).not.toContain('POST');
  });
});
