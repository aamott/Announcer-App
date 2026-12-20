import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env.js';
import worker from './index.js';
import { saveWidgetCallout } from './callout.js';

const WIDGET = '10000000-0000-4000-8000-000000000001';
const ACTOR = '20000000-0000-4000-8000-000000000002';
const env: Env = {
  SUPABASE_URL: 'https://supabase.test',
  SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  STRIPE_SECRET_KEY: 'stripe-key',
  ALLOWED_ORIGINS: 'https://dashboard.test',
  ALLOW_DEV_AUTH: 'false',
};
const content = { heading: 'Hello', body: 'Welcome', linkLabel: '', linkUrl: '' };

afterEach(() => vi.unstubAllGlobals());

describe('saveWidgetCallout', () => {
  it('rejects a malformed widget ID without calling PostgREST', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);

    await expect(saveWidgetCallout(env, 'not-a-uuid', ACTOR, content)).resolves.toEqual({
      status: 404,
      body: { error: 'Callout unavailable.' },
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects invalid content without calling the save RPC', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);

    await expect(
      saveWidgetCallout(env, WIDGET, ACTOR, {
        ...content,
        linkLabel: 'Visit',
        linkUrl: 'javascript:alert(1)',
      }),
    ).resolves.toEqual({
      status: 400,
      body: { error: 'Check the text lengths and use an HTTP or HTTPS URL with a link label.' },
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('saves validated content through the authenticated actor RPC', async () => {
    const result = { config: { callout: content }, updatedAt: '2030-01-01T00:00:00Z' };
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(
        Response.json({ id: ACTOR, email_confirmed_at: '2026-01-01T00:00:00Z' }),
      )
      .mockResolvedValueOnce(Response.json(result));
    vi.stubGlobal('fetch', fetch);

    const request = new Request(`https://api.test/widgets/${WIDGET}/callout`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer widget-editor-session' },
      body: JSON.stringify({ ...content, heading: '  Hello  ', p_actor: WIDGET }),
    });
    const response = await worker.fetch(request, env);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual(result);

    expect(fetch).toHaveBeenCalledTimes(2);
    const [url, init] = fetch.mock.calls[1] ?? [];
    expect(String(url)).toBe('https://supabase.test/rest/v1/rpc/save_widget_callout');
    expect(init?.method).toBe('POST');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer service-key');
    expect(JSON.parse(String(init?.body))).toEqual({
      p_widget_id: WIDGET,
      p_actor: ACTOR,
      p_content: content,
    });
  });

  it('returns unavailable when the save RPC reports no accessible widget', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(null)),
    );

    await expect(saveWidgetCallout(env, WIDGET, ACTOR, content)).resolves.toEqual({
      status: 404,
      body: { error: 'Callout unavailable.' },
    });
  });
});

describe('Callout worker route authorization', () => {
  it('rejects unauthenticated saves before calling the save RPC', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const request = new Request(`https://api.test/widgets/${WIDGET}/callout`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(content),
    });

    const response = await worker.fetch(request, env);

    expect(response.status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
  });
});
