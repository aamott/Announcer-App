import { describe, expect, it, vi } from 'vitest';
import { buildWidgetRuntimePayload, capAnnouncements } from './data.js';
import type { PublicAnnouncement } from '@announceit/types';

// Build N fake announcements for testing.
function makeAnnouncements(n: number): PublicAnnouncement[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `a${i}`,
    title: `Title ${i}`,
    content: `Body ${i}`,
    sortOrder: i,
  }));
}

describe('capAnnouncements', () => {
  it('shows the default number of announcements for null and invalid legacy values', () => {
    const items = makeAnnouncements(20);
    expect(capAnnouncements(items, null)).toEqual(items.slice(0, 15));
    expect(capAnnouncements(items, 0)).toEqual(items.slice(0, 15));
    expect(capAnnouncements(items, -2)).toEqual(items.slice(0, 15));
    expect(capAnnouncements(items, NaN)).toEqual(items.slice(0, 15));
    expect(capAnnouncements(items, Infinity)).toEqual(items.slice(0, 15));
  });

  it('caps to the first N items when maxItems is a positive integer', () => {
    const items = makeAnnouncements(10);
    expect(capAnnouncements(items, 3)).toEqual(items.slice(0, 3));
  });

  it('floors non-integer maxItems', () => {
    const items = makeAnnouncements(10);
    expect(capAnnouncements(items, 3.9)).toEqual(items.slice(0, 3));
  });

  it('returns all items when maxItems exceeds the length', () => {
    const items = makeAnnouncements(3);
    expect(capAnnouncements(items, 10)).toEqual(items);
  });

  it('returns a copy when a legacy null cap uses the default', () => {
    const items = makeAnnouncements(3);
    const result = capAnnouncements(items, null);
    expect(result).toEqual(items);
    expect(result).not.toBe(items);
  });

  it('returns a copy when capped (slice already copies)', () => {
    const items = makeAnnouncements(5);
    const result = capAnnouncements(items, 2);
    expect(result).toEqual(items.slice(0, 2));
    expect(result).not.toBe(items);
  });

  it('uses the default when a positive fraction floors below one', () => {
    const items = makeAnnouncements(20);
    expect(capAnnouncements(items, 0.5)).toEqual(items.slice(0, 15));
    expect(capAnnouncements(items, 0.9)).toEqual(items.slice(0, 15));
  });

  it('clamps oversized values to the maximum of 25', () => {
    const items = makeAnnouncements(30);
    expect(capAnnouncements(items, 26)).toEqual(items.slice(0, 25));
    expect(capAnnouncements(items, 1e30)).toEqual(items.slice(0, 25));
  });

  it('uses the default for negative zero', () => {
    const items = makeAnnouncements(20);
    expect(capAnnouncements(items, -0)).toEqual(items.slice(0, 15));
  });
});

it('keeps the approved website list out of the served payload and cached content', async () => {
  const config = {
    themeId: 'default',
    tokens: {},
    customCss: null,
    maxItems: 15,
    allowedDomains: ['private.example'],
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json([])),
  );
  try {
    const payload = await buildWidgetRuntimePayload(
      {
        SUPABASE_URL: 'https://db.test',
        SUPABASE_SERVICE_ROLE_KEY: 'service',
        DEFAULT_CACHE_TTL_SECONDS: '30',
      },
      { id: 'widget', owner_id: 'owner', config },
      30,
    );
    expect(JSON.stringify(payload)).not.toContain('private.example');
    expect(payload.config.maxItems).toBe(15);
    expect(config.allowedDomains).toEqual(['private.example']);
  } finally {
    vi.unstubAllGlobals();
  }
});
