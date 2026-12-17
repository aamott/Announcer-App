/**
 * Offline serving-path integration test: routing, data loading, billing, and
 * payload construction run together against a scripted PostgREST boundary.
 * These tests pin the cost contract that motivated the serving refactor: the
 * widget and subscription share one read, and restricted widgets skip content.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from './index.js';
import type { Env } from './env.js';

const env = {
  DEFAULT_CACHE_TTL_SECONDS: '30',
  SUPABASE_URL: 'https://db.test',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
} satisfies Env;

const WIDGET_ID = '10000000-0000-0000-0000-000000000001';
const WIDGET_URL = `https://widgets.test/widget/${WIDGET_ID}`;
const SAMPLED_WIDGET_ID = '10000000-0000-0000-0000-000000000002';
const FAIL_OPEN_WIDGET_ID = '10000000-0000-0000-0000-000000000003';

const CONFIG = {
  themeId: 'default',
  tokens: {},
  customCss: null,
  maxItems: null,
  restrictedMessage: 'Temporarily unavailable',
  callout: { heading: 'Hello', body: 'Welcome', linkLabel: '', linkUrl: '' },
};

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: async () => body } as unknown as Response;
}

/** Scripts the PostgREST responses for an active widget serve. */
function stubServingPath(options: {
  readonly viewCount: number;
  readonly billingUnavailable?: boolean;
  readonly subscriptionMissing?: boolean;
  readonly subscriptionUnavailable?: boolean;
  readonly writeUnavailable?: boolean;
  readonly callout?: boolean;
  readonly domainRestricted?: boolean;
}): string[] {
  const urls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      urls.push(url);
      if (init?.method === 'POST' && url.includes('/usage_events')) {
        return options.writeUnavailable ? new Response(null, { status: 503 }) : jsonResponse({});
      }
      if (url.includes('/widgets?id=eq.')) {
        const withSubscription = url.includes('subscription:subscriptions');
        if (withSubscription && options.subscriptionUnavailable) {
          return new Response(null, { status: 403 });
        }
        return jsonResponse([
          {
            id: new URL(url).searchParams.get('id')?.slice('eq.'.length),
            owner_id: 'owner-1',
            config: options.domainRestricted
              ? { ...CONFIG, allowedDomains: ['https://approved.test'] }
              : CONFIG,
            ...(options.callout && { type: 'callout' }),
            status: 'active',
            deleted_at: null,
            first_served_at: '2026-01-01T00:00:00.000Z',
            ...(withSubscription && {
              owner: {
                subscription: options.subscriptionMissing
                  ? null
                  : {
                      tier: 'free',
                      status: 'active',
                      payg_enabled: false,
                      spending_cap_cents: null,
                      current_period_start: '2026-06-01T00:00:00.000Z',
                    },
              },
            }),
          },
        ]);
      }
      if (url.includes('/subscriptions?')) {
        return new Response(null, { status: 403 });
      }
      if (url.endsWith('/rpc/sum_owner_widget_views_since')) {
        return options.billingUnavailable
          ? new Response('upstream details', { status: 503 })
          : jsonResponse(options.viewCount);
      }
      if (url.endsWith('/rpc/list_widget_public_announcements')) return jsonResponse([]);
      if (url.includes('/announcements?')) return jsonResponse([]);
      throw new Error(`unscripted fetch: ${url}`);
    }),
  );
  return urls;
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

beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('widget serving path PostgREST cost', () => {
  it('returns 404 for a malformed widget ID without a database request', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const request = new Request('https://widgets.test/widget/not-a-widget-id');
    const res = await worker.fetch(request, env, ctx());

    expect(res.status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('uses one widget read and one usage lookup before a normal content serve', async () => {
    const scripted = stubServingPath({ viewCount: 0 });
    const context = ctx();
    const res = await worker.fetch(new Request(WIDGET_URL), env, context);
    await Promise.all(context.pending);

    expect(res.status).toBe(200);
    const payload = await res.json();
    expect(payload).toMatchObject({ widgetId: WIDGET_ID, announcements: [] });
    expect(payload).not.toHaveProperty('owner');
    const lookups = scripted
      .map((url) => new URL(url).pathname)
      .filter((path) => path !== '/rest/v1/usage_events');
    expect(lookups).toEqual([
      '/rest/v1/widgets',
      '/rest/v1/rpc/sum_owner_widget_views_since',
      '/rest/v1/rpc/list_widget_public_announcements',
    ]);
    expect(console.info).not.toHaveBeenCalled();
  });

  it('serves a Callout through the shared domain and billing checks without a feed lookup', async () => {
    const scripted = stubServingPath({ viewCount: 0, callout: true });
    const res = await worker.fetch(new Request(WIDGET_URL), env, ctx());

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      widgetId: WIDGET_ID,
      announcements: [],
      rendered: { markup: expect.stringContaining('Hello') },
    });
    expect(scripted.map((url) => new URL(url).pathname)).toEqual([
      '/rest/v1/widgets',
      '/rest/v1/rpc/sum_owner_widget_views_since',
    ]);
  });

  it('denies a Callout from an unapproved domain before billing or usage recording', async () => {
    const scripted = stubServingPath({ viewCount: 0, callout: true, domainRestricted: true });
    const request = new Request(WIDGET_URL, { headers: { Origin: 'https://other.test' } });

    const res = await worker.fetch(request, env, ctx());

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ unavailable: true, state: 'unapproved-site' });
    expect(scripted.map((url) => new URL(url).pathname)).toEqual(['/rest/v1/widgets']);
    expect(scripted.some((url) => url.includes('/usage_events'))).toBe(false);
  });

  it('skips announcement loading entirely for a restricted serve', async () => {
    vi.mocked(Math.random).mockReturnValue(0);
    const scripted = stubServingPath({ viewCount: 10_000 });
    const res = await worker.fetch(new Request(WIDGET_URL), env, ctx());

    expect(res.status).toBe(200);
    expect((await res.json()) as Record<string, unknown>).toMatchObject({
      widgetId: WIDGET_ID,
      restricted: true,
      message: 'Temporarily unavailable',
    });
    expect(scripted.map((url) => new URL(url).pathname)).toEqual([
      '/rest/v1/widgets',
      '/rest/v1/rpc/sum_owner_widget_views_since',
    ]);
    expect(console.info).toHaveBeenCalledExactlyOnceWith({
      event: 'widget_billing',
      operation: 'billing_read',
      outcome: 'restricted',
      duration_ms: expect.any(Number),
      sample_rate: 0.01,
      payload_format: 'legacy',
    });
  });

  it('uses the free allowance without a second subscription read when the mirror is missing', async () => {
    const scripted = stubServingPath({ viewCount: 1_000, subscriptionMissing: true });
    const res = await worker.fetch(new Request(WIDGET_URL), env, ctx());

    expect(await res.json()).toMatchObject({ restricted: true });
    expect(scripted.map((url) => new URL(url).pathname)).toEqual([
      '/rest/v1/widgets',
      '/rest/v1/rpc/sum_owner_widget_views_since',
    ]);
  });

  it('serves content through the separate reads when the subscription lookup fails', async () => {
    const scripted = stubServingPath({ viewCount: 10_000, subscriptionUnavailable: true });
    const context = ctx();
    const res = await worker.fetch(new Request(WIDGET_URL), env, context);
    await Promise.all(context.pending);

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ announcements: [] });
    expect(scripted.slice(0, 4).map((url) => new URL(url).pathname)).toEqual([
      '/rest/v1/widgets',
      '/rest/v1/widgets',
      '/rest/v1/subscriptions',
      '/rest/v1/rpc/list_widget_public_announcements',
    ]);
  });

  it('samples timing for each successful operation in an eligible serve', async () => {
    vi.mocked(Math.random).mockReturnValue(0);
    stubServingPath({ viewCount: 0 });
    const context = ctx();
    const request = new Request(`https://widgets.test/widget/${SAMPLED_WIDGET_ID}?v=2`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    await worker.fetch(request, env, context);
    await Promise.all(context.pending);

    expect(console.info).toHaveBeenCalledTimes(3);
    for (const [operation, outcome] of [
      ['billing_read', 'allowed'],
      ['announcement_read', 'ok'],
      ['usage_write', 'ok'],
    ]) {
      expect(console.info).toHaveBeenCalledWith({
        event: 'widget_billing',
        operation,
        outcome,
        duration_ms: expect.any(Number),
        sample_rate: 0.01,
        ...(operation === 'billing_read' && { payload_format: 'rendered' }),
      });
    }
  });

  it('emits unsampled billing and metering warnings while serving through failures', async () => {
    stubServingPath({ viewCount: 0, billingUnavailable: true, writeUnavailable: true });
    const context = ctx();
    const request = new Request(`https://widgets.test/widget/${FAIL_OPEN_WIDGET_ID}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    const res = await worker.fetch(request, env, context);
    await Promise.all(context.pending);

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ widgetId: FAIL_OPEN_WIDGET_ID, announcements: [] });
    expect(console.info).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledTimes(2);
    for (const [operation, outcome] of [
      ['billing_read', 'fail_open'],
      ['usage_write', 'failed'],
    ]) {
      expect(console.warn).toHaveBeenCalledWith({
        event: 'widget_billing',
        operation,
        outcome,
        duration_ms: expect.any(Number),
        sample_rate: 1,
        ...(operation === 'billing_read' && { payload_format: 'legacy' }),
      });
    }
  });
});
