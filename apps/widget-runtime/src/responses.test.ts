import { describe, expect, it, vi } from 'vitest';
import type { WidgetRuntimePayload } from '@announceit/types';
import { jsonResponse } from './responses.js';

describe('jsonResponse cache semantics', () => {
  const body: WidgetRuntimePayload = {
    widgetId: 'w1',
    config: { themeId: 'default', tokens: {}, customCss: null, maxItems: null },
    announcements: [],
    rendered: {
      css: '.announceit-widget {}',
      markup: '<section class="announceit-widget"></section>',
      state: 'empty',
    },
    cacheTtlSeconds: 30,
  };

  it('uses private browser caching so shared/edge caches cannot serve across visitors', () => {
    const res = jsonResponse(body, 30);
    const cc = res.headers.get('Cache-Control') ?? '';
    expect(cc).toContain('private');
    expect(cc).toContain('max-age=30');
    expect(cc).not.toContain('public');
  });

  it('does not use stale-while-revalidate (stale content + phantom billable revalidations)', () => {
    const res = jsonResponse(body, 30);
    expect(res.headers.get('Cache-Control') ?? '').not.toContain('stale-while-revalidate');
  });

  it('serializes the payload as JSON with CORS headers', async () => {
    const res = jsonResponse(body, 30);
    expect(res.headers.get('Content-Type')).toContain('application/json');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(await res.json()).toMatchObject({ widgetId: 'w1' });
  });

  it('exposes the original cache deadline only for first-paint content', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(10_000);
    try {
      const res = jsonResponse(body, 5);
      expect(res.headers.get('AnnounceIt-Cache-Expires')).toBe('15000');
      expect(res.headers.get('Access-Control-Expose-Headers')).toBe('AnnounceIt-Cache-Expires');
      const unavailable = jsonResponse(
        { widgetId: 'w1', unavailable: true, state: 'empty' },
        5,
        'no-store',
      );
      expect(unavailable.headers.has('AnnounceIt-Cache-Expires')).toBe(false);
    } finally {
      now.mockRestore();
    }
  });
});
