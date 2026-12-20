/**
 * Worker-level lifecycle semantics: draft/archived/deleted widgets never
 * record usage nor first-served, while active serves instrument both.
 * Data/billing modules are mocked so the routing + orchestration is under test.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env.js';

const {
  loadWidgetServingStateMock,
  buildWidgetRuntimePayloadMock,
  recordBillableViewMock,
  recordFirstServedMock,
  evaluateWidgetSpendingMock,
} = vi.hoisted(() => ({
  loadWidgetServingStateMock: vi.fn(),
  buildWidgetRuntimePayloadMock: vi.fn(),
  recordBillableViewMock: vi.fn(async () => {}),
  recordFirstServedMock: vi.fn(async () => {}),
  evaluateWidgetSpendingMock: vi.fn(async (): Promise<{ canServe: boolean } | null> => null),
}));

vi.mock('./data.js', () => ({
  loadWidgetServingState: loadWidgetServingStateMock,
  buildWidgetRuntimePayload: buildWidgetRuntimePayloadMock,
  recordBillableView: recordBillableViewMock,
  recordFirstServed: recordFirstServedMock,
}));
vi.mock('./billing-guard.js', () => ({
  evaluateWidgetSpending: evaluateWidgetSpendingMock,
}));

import worker from './index.js';

const env = { DEFAULT_CACHE_TTL_SECONDS: '30' } satisfies Env;

function ctx() {
  const pending: Promise<unknown>[] = [];
  return {
    pending,
    waitUntil(p: Promise<unknown>) {
      pending.push(p);
    },
  } as unknown as ExecutionContext & { pending: Promise<unknown>[] };
}

let testClient = 0;

function request(widgetId: string, headers: Record<string, string> = {}): Request {
  return new Request(`https://widgets.test/widget/${widgetId}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0',
      'CF-Connecting-IP': `192.0.2.${testClient}`,
      ...headers,
    },
  });
}

function embedRequest(widgetId: string): Request {
  return request(widgetId, {
    Origin: 'https://customer.example',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Dest': 'empty',
  });
}

const CONFIG = {
  themeId: 'default',
  tokens: {},
  customCss: null,
  maxItems: null,
  restrictedMessage: null,
};

function activeState(firstServedAt: string | null = null) {
  return {
    kind: 'active' as const,
    firstServedAt,
    widget: {
      id: 'w1',
      owner_id: 'owner-1',
      config: CONFIG,
    },
  };
}

function readyPayload() {
  return {
    widgetId: 'w1',
    config: CONFIG,
    announcements: [],
    rendered: { css: '', markup: '', state: 'empty' as const },
    cacheTtlSeconds: 30,
  };
}

beforeEach(() => {
  testClient += 1;
  vi.clearAllMocks();
  evaluateWidgetSpendingMock.mockResolvedValue(null);
  buildWidgetRuntimePayloadMock.mockResolvedValue(readyPayload());
});

describe('widget route lifecycle orchestration', () => {
  it('serves unavailable for draft widgets with no usage and no first-served', async () => {
    loadWidgetServingStateMock.mockResolvedValueOnce({ kind: 'unavailable', state: 'empty' });
    const res = await worker.fetch(request('w1'), env, ctx());
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ widgetId: 'w1', unavailable: true, state: 'empty' });
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(recordBillableViewMock).not.toHaveBeenCalled();
    expect(recordFirstServedMock).not.toHaveBeenCalled();
    // Billing is never even evaluated for lifecycle-unavailable widgets.
    expect(evaluateWidgetSpendingMock).not.toHaveBeenCalled();
  });

  it('serves the generic unavailable contract for archived/deleted widgets', async () => {
    loadWidgetServingStateMock.mockResolvedValueOnce({ kind: 'unavailable', state: 'unavailable' });
    const res = await worker.fetch(request('w1'), env, ctx());
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ widgetId: 'w1', unavailable: true, state: 'unavailable' });
    expect(recordBillableViewMock).not.toHaveBeenCalled();
  });

  it('404s missing widgets without usage or first-served', async () => {
    loadWidgetServingStateMock.mockResolvedValueOnce({ kind: 'missing' });
    const res = await worker.fetch(request('w1'), env, ctx());
    expect(res.status).toBe(404);
    expect(recordBillableViewMock).not.toHaveBeenCalled();
    expect(recordFirstServedMock).not.toHaveBeenCalled();
  });

  it('serves active widgets with usage + first-served instrumentation for browser embeds', async () => {
    loadWidgetServingStateMock.mockResolvedValueOnce(activeState(null));
    const res = await worker.fetch(embedRequest('w1'), env, ctx());
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.widgetId).toBe('w1');
    expect(recordBillableViewMock).toHaveBeenCalledTimes(1);
    expect(recordFirstServedMock).toHaveBeenCalledWith(env, 'w1', null);
    expect(evaluateWidgetSpendingMock).toHaveBeenCalledWith(env, 'owner-1', undefined, false);
    expect(buildWidgetRuntimePayloadMock).toHaveBeenCalledTimes(1);
  });

  it('uses the resolved widget identity for background usage and installation writes', async () => {
    loadWidgetServingStateMock.mockResolvedValueOnce(activeState());
    await worker.fetch(embedRequest('requested-id'), env, ctx());
    expect(recordBillableViewMock).toHaveBeenCalledWith(env, 'w1', {
      billable: true,
      ownerId: 'owner-1',
    });
    expect(recordFirstServedMock).toHaveBeenCalledWith(env, 'w1', null);
  });

  it.each([
    ['', 'legacy'],
    ['?v=2', 'rendered'],
    ['?v=unknown', 'legacy'],
  ])('serves %s through the same billing path', async (query, format) => {
    loadWidgetServingStateMock.mockResolvedValueOnce(activeState());
    const incoming = embedRequest('w1');
    const res = await worker.fetch(new Request(incoming.url + query, incoming), env, ctx());
    const body = await res.json();
    const full = readyPayload();
    const { widgetId, rendered, cacheTtlSeconds } = full;

    expect(body).toEqual(format === 'rendered' ? { widgetId, rendered, cacheTtlSeconds } : full);
    expect(res.headers.get('Cache-Control')).toBe('private, max-age=30');
    expect(res.headers.get('Vary')).toBe('Origin, Referer');
    expect(evaluateWidgetSpendingMock).toHaveBeenCalledTimes(1);
    expect(buildWidgetRuntimePayloadMock).toHaveBeenCalledTimes(1);
    expect(recordBillableViewMock).toHaveBeenCalledTimes(1);
  });

  it('clamps a configured TTL above the hard maximum to MAX_CACHE_TTL_SECONDS', async () => {
    const res = await worker.fetch(
      new Request('https://widgets.test/embed/w1.js'),
      { ...env, DEFAULT_CACHE_TTL_SECONDS: '9999' },
      ctx(),
    );
    expect(res.headers.get('Cache-Control')).toBe(
      'public, max-age=300, stale-while-revalidate=86400',
    );
  });

  it('uses one cached content snapshot for both response formats', async () => {
    let cached: Response | undefined;
    const cache = {
      match: vi.fn(async () => cached?.clone()),
      put: vi.fn(async (_key: string, value: Response) => {
        cached = value;
      }),
    };
    vi.stubGlobal('caches', { open: async () => cache });
    try {
      const state = activeState();
      loadWidgetServingStateMock.mockResolvedValue({
        ...state,
        widget: { ...state.widget, type: 'callout', content_revision: 'revision-1' },
      });
      const versionedEnv = { ...env, CF_VERSION_METADATA: { id: 'test-build' } };
      const context = ctx();
      const compact = await worker.fetch(request('w1?v=2'), versionedEnv, context);
      await Promise.all(context.pending);
      const legacy = await worker.fetch(request('w1'), versionedEnv, ctx());

      expect(await compact.json()).not.toHaveProperty('config');
      expect(await legacy.json()).toEqual(readyPayload());
      expect(cache.match.mock.calls).toHaveLength(2);
      expect(cache.put).toHaveBeenCalledOnce();
      expect(buildWidgetRuntimePayloadMock).toHaveBeenCalledOnce();
      expect(evaluateWidgetSpendingMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each<Record<string, string>>([
    {},
    { Origin: 'https://copied.example' },
    { Origin: 'null', Referer: 'https://customer.example/' },
    { Origin: 'https://sub.customer.example' },
  ])('returns the denied-embed notice before billing for $Origin', async (headers) => {
    const state = activeState();
    loadWidgetServingStateMock.mockResolvedValueOnce({
      ...state,
      widget: { ...state.widget, config: { ...CONFIG, allowedDomains: ['customer.example'] } },
    });
    const response = await worker.fetch(request('w1', headers), env, ctx());
    expect(await response.json()).toEqual({
      widgetId: 'w1',
      unavailable: true,
      state: 'unapproved-site',
    });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(evaluateWidgetSpendingMock).not.toHaveBeenCalled();
    expect(buildWidgetRuntimePayloadMock).not.toHaveBeenCalled();
    expect(recordBillableViewMock).not.toHaveBeenCalled();
    expect(recordFirstServedMock).not.toHaveBeenCalled();
  });

  it.each<Record<string, string>>([
    { Origin: 'https://CUSTOMER.example:443' },
    { Referer: 'https://customer.example/path' },
  ])('passes approved website evidence to billing', async (headers) => {
    const state = activeState();
    loadWidgetServingStateMock.mockResolvedValueOnce({
      ...state,
      widget: { ...state.widget, config: { ...CONFIG, allowedDomains: ['customer.example'] } },
    });
    await worker.fetch(request('w1', headers), env, ctx());
    expect(evaluateWidgetSpendingMock).toHaveBeenCalledWith(env, 'owner-1', undefined, true);
    expect(recordBillableViewMock).toHaveBeenCalledOnce();
  });

  it('treats a loopback dashboard on a different port as cross-site embed evidence', async () => {
    loadWidgetServingStateMock.mockResolvedValueOnce(activeState(null));
    const localEmbedRequest = new Request('http://127.0.0.1:8788/widget/w1', {
      headers: {
        Origin: 'http://127.0.0.1:5173',
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Dest': 'empty',
      },
    });

    const res = await worker.fetch(localEmbedRequest, env, ctx());
    expect(res.status).toBe(200);
    expect(recordFirstServedMock).toHaveBeenCalledWith(env, 'w1', null);
  });

  it('does not count payload hits without an Origin or Referer as first-served evidence', async () => {
    loadWidgetServingStateMock.mockResolvedValueOnce(activeState(null));
    const res = await worker.fetch(request('w1'), env, ctx());
    expect(res.status).toBe(200);
    // Serving and usage accounting are deliberately unaffected; only the
    // onboarding evidence write is suppressed.
    expect(recordBillableViewMock).toHaveBeenCalledTimes(1);
    expect(recordFirstServedMock).not.toHaveBeenCalled();
  });

  it('schedules only the usage write for an already verified browser embed', async () => {
    loadWidgetServingStateMock.mockResolvedValueOnce(activeState('2026-02-01T00:00:00Z'));
    const context = ctx();
    const res = await worker.fetch(embedRequest('w1'), env, context);

    expect(res.status).toBe(200);
    expect(context.pending).toHaveLength(1);
    expect(recordBillableViewMock).toHaveBeenCalledExactlyOnceWith(env, 'w1', {
      billable: true,
      ownerId: 'owner-1',
    });
    expect(recordFirstServedMock).not.toHaveBeenCalled();
  });

  it('serves a fraud-filtered request without scheduling a usage write', async () => {
    loadWidgetServingStateMock.mockResolvedValueOnce(activeState('2026-02-01T00:00:00Z'));
    const context = ctx();
    const res = await worker.fetch(
      request('w1', { 'User-Agent': 'Example crawler' }),
      env,
      context,
    );

    expect(res.status).toBe(200);
    expect(context.pending).toHaveLength(0);
    expect(recordBillableViewMock).not.toHaveBeenCalled();
  });

  it('does not count runtime-host Origins as cross-site embed evidence', async () => {
    loadWidgetServingStateMock.mockResolvedValueOnce(activeState(null));
    await worker.fetch(request('w1', { Origin: 'https://widgets.test' }), env, ctx());
    expect(recordFirstServedMock).not.toHaveBeenCalled();
  });

  it('accepts a cross-site Referer as embed evidence when Origin is unavailable', async () => {
    loadWidgetServingStateMock.mockResolvedValueOnce(activeState(null));
    const res = await worker.fetch(
      request('w1', { Referer: 'https://customer.example/blog/post' }),
      env,
      ctx(),
    );
    expect(res.status).toBe(200);
    expect(recordFirstServedMock).toHaveBeenCalledWith(env, 'w1', null);
  });

  it('does not count cross-site navigations that browser metadata proves are not fetches', async () => {
    loadWidgetServingStateMock.mockResolvedValueOnce(activeState(null));
    const res = await worker.fetch(
      request('w1', {
        Referer: 'https://customer.example/blog/post',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Dest': 'document',
      }),
      env,
      ctx(),
    );
    expect(res.status).toBe(200);
    expect(recordFirstServedMock).not.toHaveBeenCalled();
  });

  it('does not record first-served evidence when content payload construction fails', async () => {
    loadWidgetServingStateMock.mockResolvedValueOnce(activeState(null));
    buildWidgetRuntimePayloadMock.mockRejectedValueOnce(new Error('announcements unavailable'));
    const res = await worker.fetch(embedRequest('w1'), env, ctx());
    expect(res.status).toBe(500);
    expect(recordFirstServedMock).not.toHaveBeenCalled();
    expect(recordBillableViewMock).not.toHaveBeenCalled();
  });

  it('restricted active payloads skip usage but can verify a browser-embed serve', async () => {
    loadWidgetServingStateMock.mockResolvedValueOnce(activeState(null));
    evaluateWidgetSpendingMock.mockResolvedValueOnce({ canServe: false });
    const res = await worker.fetch(embedRequest('w1'), env, ctx());
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.restricted).toBe(true);
    expect(recordBillableViewMock).not.toHaveBeenCalled();
    expect(recordFirstServedMock).toHaveBeenCalledWith(env, 'w1', null);
    // Restricted serves use config already present on the widget row; the
    // runtime must not pay the announcement/rendering cost for hidden content.
    expect(buildWidgetRuntimePayloadMock).not.toHaveBeenCalled();
  });
});
