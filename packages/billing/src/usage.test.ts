import { afterEach, describe, expect, it, vi } from 'vitest';
import { sumOwnerWidgetViewsSince } from './usage.js';

const URL = 'https://db.test/';
const SINCE = '2026-01-01T16:00:00.000Z';
const OWNER = 'owner-1';

afterEach(() => vi.unstubAllGlobals());

describe('sumOwnerWidgetViewsSince', () => {
  it.each([0, 1_500, 2_000_001])(
    'returns the exact scalar total %i in one request',
    async (total) => {
      const fetch = vi.fn(async () => Response.json(total));
      vi.stubGlobal('fetch', fetch);
      expect(await sumOwnerWidgetViewsSince(URL, 'service-key', OWNER, SINCE)).toBe(total);
      expect(fetch).toHaveBeenCalledExactlyOnceWith(
        'https://db.test/rest/v1/rpc/sum_owner_widget_views_since',
        {
          method: 'POST',
          headers: {
            apikey: 'service-key',
            Authorization: 'Bearer service-key',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ p_owner_id: OWNER, p_since: SINCE }),
        },
      );
    },
  );

  it('rejects a failed request without exposing the upstream response body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ error: 'internal detail' }, { status: 503 })),
    );
    await expect(sumOwnerWidgetViewsSince(URL, 'service-key', OWNER, SINCE)).rejects.toThrow(
      /^Usage total lookup failed: 503$/,
    );
  });

  it.each([null, [], { total: 1 }, '1', 1.5, Number.MAX_SAFE_INTEGER + 1])(
    'rejects an invalid or imprecise count (%j)',
    async (body) => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json(body)),
      );
      await expect(sumOwnerWidgetViewsSince(URL, 'service-key', OWNER, SINCE)).rejects.toThrow(
        'Usage total lookup returned an invalid count',
      );
    },
  );
});
