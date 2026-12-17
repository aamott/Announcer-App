import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WidgetRuntimePayload } from '@announceit/types';
import type { Env } from './env.js';
import type { WidgetRow } from './supabase.js';
import { loadCachedWidgetContent } from './content-cache.js';

const NOW = Date.parse('2030-06-15T12:00:00Z');
const TRANSITION = new Date(NOW + 10_000).toISOString();
const payload: WidgetRuntimePayload = {
  widgetId: 'widget-1',
  config: {
    themeId: 'default',
    tokens: {},
    customCss: null,
    maxItems: 15,
    restrictedMessage: null,
  },
  announcements: [],
  rendered: { css: '', markup: '', state: 'empty' },
  cacheTtlSeconds: 30,
};

const widget: WidgetRow = {
  id: 'widget-1',
  owner_id: 'owner-1',
  config: payload.config,
  content_revision: 'revision-1',
};

function setup(nextTransition: string | null = null, withVersion = true) {
  const values = new Map<string, Response>();
  const cache = {
    match: vi.fn(async (key: RequestInfo | URL) => values.get(String(key))?.clone()),
    put: vi.fn(async (key: RequestInfo | URL, value: Response) => {
      values.set(String(key), value.clone());
    }),
  };
  vi.stubGlobal('caches', { open: vi.fn(async () => cache) });
  const fetch = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) =>
    Response.json(nextTransition),
  );
  vi.stubGlobal('fetch', fetch);
  const pending: Promise<unknown>[] = [];
  const ctx = {
    waitUntil(promise: Promise<unknown>) {
      pending.push(promise);
    },
  } as unknown as ExecutionContext;
  const env: Env = {
    DEFAULT_CACHE_TTL_SECONDS: '30',
    ...(withVersion && { CF_VERSION_METADATA: { id: 'script-42' } }),
    SUPABASE_URL: 'https://supabase.test',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  };
  return { cache, ctx, env, fetch, pending };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('loadCachedWidgetContent', () => {
  it('bypasses cache and schedule lookup without a deployed revision key', async () => {
    const { env, ctx, fetch } = setup(null, false);
    const load = vi.fn(async () => payload);

    await expect(
      loadCachedWidgetContent('https://widgets.test', env, ctx, widget, load),
    ).resolves.toBe(payload);

    expect(load).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('caches rendered content only until the next schedule transition', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const { cache, ctx, env, fetch, pending } = setup(TRANSITION);
    const load = vi.fn(async () => payload);

    const first = await loadCachedWidgetContent('https://widgets.test', env, ctx, widget, load);
    await Promise.all(pending);

    expect(first.cacheTtlSeconds).toBe(10);
    expect(load).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledOnce();
    expect(cache.put).toHaveBeenCalledOnce();
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))).toMatchObject({
      p_widget_id: widget.id,
      p_after: new Date(NOW).toISOString(),
    });

    vi.setSystemTime(NOW + 3_000);
    const hit = await loadCachedWidgetContent('https://widgets.test', env, ctx, widget, load);
    expect(hit.cacheTtlSeconds).toBe(7);
    expect(load).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('uses a new cache entry after content revision changes', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const { ctx, env, pending } = setup(null);
    const load = vi.fn(async () => payload);

    await loadCachedWidgetContent('https://widgets.test', env, ctx, widget, load);
    await Promise.all(pending);
    await loadCachedWidgetContent(
      'https://widgets.test',
      env,
      ctx,
      { ...widget, content_revision: 'revision-2' },
      load,
    );

    expect(load).toHaveBeenCalledTimes(2);
  });

  it('caches Callout content by revision without looking up a schedule transition', async () => {
    const { cache, ctx, env, fetch, pending } = setup();
    const callout = { ...widget, type: 'callout' as const };
    const load = vi.fn(async () => payload);

    await loadCachedWidgetContent('https://widgets.test', env, ctx, callout, load);
    await Promise.all(pending);

    expect(fetch).not.toHaveBeenCalled();
    expect(cache.put).toHaveBeenCalledOnce();
    expect(String(cache.put.mock.calls[0]?.[0])).toContain('/revision-1/');
  });
});
