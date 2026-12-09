/**
 * Worker-level lifecycle semantics: draft/archived/deleted widgets never
 * record usage nor first-served, while active serves instrument both.
 * Data/billing modules are mocked so the routing + orchestration is under test.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env.js';

const {
  loadWidgetRuntimeStateMock,
  recordBillableViewMock,
  recordFirstServedMock,
  evaluateWidgetSpendingMock,
} = vi.hoisted(() => ({
  loadWidgetRuntimeStateMock: vi.fn(),
  recordBillableViewMock: vi.fn(async () => {}),
  recordFirstServedMock: vi.fn(async () => {}),
  evaluateWidgetSpendingMock: vi.fn(async (): Promise<{ canServe: boolean } | null> => null),
}));

vi.mock('./data.js', () => ({
  loadWidgetRuntimeState: loadWidgetRuntimeStateMock,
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

function request(widgetId: string, headers: Record<string, string> = {}): Request {
  return new Request(`https://widgets.test/widget/${widgetId}`, { headers });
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

function readyState(firstServedAt: string | null = null) {
  return {
    kind: 'ready' as const,
    firstServedAt,
    payload: {
      widgetId: 'w1',
      config: CONFIG,
      announcements: [],
      rendered: { css: '', markup: '', state: 'empty' as const },
      cacheTtlSeconds: 30,
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  evaluateWidgetSpendingMock.mockResolvedValue(null);
});

describe('widget route lifecycle orchestration', () => {
  it('serves unavailable for draft widgets with no usage and no first-served', async () => {
    loadWidgetRuntimeStateMock.mockResolvedValueOnce({ kind: 'unavailable', state: 'empty' });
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
    loadWidgetRuntimeStateMock.mockResolvedValueOnce({ kind: 'unavailable', state: 'unavailable' });
    const res = await worker.fetch(request('w1'), env, ctx());
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ widgetId: 'w1', unavailable: true, state: 'unavailable' });
    expect(recordBillableViewMock).not.toHaveBeenCalled();
  });

  it('404s missing widgets without usage or first-served', async () => {
    loadWidgetRuntimeStateMock.mockResolvedValueOnce({ kind: 'missing' });
    const res = await worker.fetch(request('w1'), env, ctx());
    expect(res.status).toBe(404);
    expect(recordBillableViewMock).not.toHaveBeenCalled();
    expect(recordFirstServedMock).not.toHaveBeenCalled();
  });

  it('serves active widgets with usage + first-served instrumentation for browser embeds', async () => {
    loadWidgetRuntimeStateMock.mockResolvedValueOnce(readyState(null));
    const res = await worker.fetch(embedRequest('w1'), env, ctx());
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.widgetId).toBe('w1');
    expect(recordBillableViewMock).toHaveBeenCalledTimes(1);
    expect(recordFirstServedMock).toHaveBeenCalledWith(env, 'w1', null);
  });

  it('treats a loopback dashboard on a different port as cross-site embed evidence', async () => {
    loadWidgetRuntimeStateMock.mockResolvedValueOnce(readyState(null));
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

  it('does not count direct curl/no-Origin payload hits as first-served evidence', async () => {
    loadWidgetRuntimeStateMock.mockResolvedValueOnce(readyState(null));
    const res = await worker.fetch(request('w1'), env, ctx());
    expect(res.status).toBe(200);
    // Serving and usage accounting are deliberately unaffected; only the
    // onboarding evidence write is suppressed.
    expect(recordBillableViewMock).toHaveBeenCalledTimes(1);
    expect(recordFirstServedMock).not.toHaveBeenCalled();
  });

  it('does not count runtime-host Origins as cross-site embed evidence', async () => {
    loadWidgetRuntimeStateMock.mockResolvedValueOnce(readyState(null));
    await worker.fetch(request('w1', { Origin: 'https://widgets.test' }), env, ctx());
    expect(recordFirstServedMock).not.toHaveBeenCalled();
  });

  it('accepts a cross-site Referer as embed evidence when Origin is unavailable', async () => {
    loadWidgetRuntimeStateMock.mockResolvedValueOnce(readyState(null));
    const res = await worker.fetch(
      request('w1', { Referer: 'https://customer.example/blog/post' }),
      env,
      ctx(),
    );
    expect(res.status).toBe(200);
    expect(recordFirstServedMock).toHaveBeenCalledWith(env, 'w1', null);
  });

  it('does not count cross-site navigations that browser metadata proves are not fetches', async () => {
    loadWidgetRuntimeStateMock.mockResolvedValueOnce(readyState(null));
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

  it('restricted active payloads skip usage but can verify a browser-embed serve', async () => {
    loadWidgetRuntimeStateMock.mockResolvedValueOnce(readyState(null));
    evaluateWidgetSpendingMock.mockResolvedValueOnce({ canServe: false });
    const res = await worker.fetch(embedRequest('w1'), env, ctx());
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.restricted).toBe(true);
    expect(recordBillableViewMock).not.toHaveBeenCalled();
    expect(recordFirstServedMock).toHaveBeenCalledWith(env, 'w1', null);
  });
});
