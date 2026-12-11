/**
 * Boundary-instant tests for the scheduling-window serving predicate and the
 * feed fetch path: out-of-window announcements are excluded, windows are
 * half-open [start, end), and null-window rows behave exactly as before
 * (published alone decides) for backward compatibility.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env.js';
import { isWithinScheduleWindow } from '@announceit/types';
import { fetchPublishedAnnouncements } from './supabase.js';

const NOW = Date.parse('2030-06-15T12:00:00Z');

describe('isWithinScheduleWindow', () => {
  it('passes null windows (pre-scheduling backward-compatible row)', () => {
    expect(isWithinScheduleWindow(null, null, NOW)).toBe(true);
  });

  it('treats undefined windows as unbounded (legacy projection rows)', () => {
    expect(isWithinScheduleWindow(undefined, undefined, NOW)).toBe(true);
  });

  it('passes exactly at the start instant (inclusive lower bound)', () => {
    expect(isWithinScheduleWindow('2030-06-15T12:00:00Z', null, NOW)).toBe(true);
  });

  it('excludes exactly at the end instant (exclusive upper bound)', () => {
    expect(isWithinScheduleWindow(null, '2030-06-15T12:00:00Z', NOW)).toBe(false);
  });

  it('excludes before the start (scheduled)', () => {
    expect(isWithinScheduleWindow('2030-06-15T12:00:01Z', null, NOW)).toBe(false);
  });

  it('excludes after the end (ended)', () => {
    expect(isWithinScheduleWindow(null, '2030-06-15T11:59:59Z', NOW)).toBe(false);
  });

  it('passes inside a bounded window', () => {
    expect(isWithinScheduleWindow('2030-06-15T11:00:00Z', '2030-06-15T13:00:00Z', NOW)).toBe(true);
  });

  it('passes a null start with a future end', () => {
    expect(isWithinScheduleWindow(null, '2030-06-16T00:00:00Z', NOW)).toBe(true);
  });

  it('passes a past start with a null end', () => {
    expect(isWithinScheduleWindow('2030-06-14T00:00:00Z', null, NOW)).toBe(true);
  });

  it('fails closed for unparseable window timestamps', () => {
    expect(isWithinScheduleWindow('not-a-date', null, NOW)).toBe(false);
    expect(isWithinScheduleWindow(null, 'not-a-date', NOW)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Feed fetch path: the defensive in-worker filter is what unit tests can
// prove deterministically; the query filter itself runs in Postgres.
// ---------------------------------------------------------------------------

const env = {
  DEFAULT_CACHE_TTL_SECONDS: '30',
  SUPABASE_URL: 'https://supabase.test',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
} satisfies Env;

function stubRows(rows: unknown[]) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string | URL) => {
      calls.push(String(url));
      return {
        ok: true,
        status: 200,
        json: async () => rows,
      } as Response;
    }),
  );
  return calls;
}

function row(id: string, starts_at: string | null, ends_at: string | null) {
  return { id, title: `T-${id}`, content: `C-${id}`, sort_order: 0, starts_at, ends_at };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('fetchPublishedAnnouncements scheduling windows', () => {
  it('excludes scheduled (future start) and ended (past end) rows, keeps live ones', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    stubRows([
      row('live-null-window', null, null),
      row('live-bounded', '2030-06-15T11:00:00Z', '2030-06-15T13:00:00Z'),
      row('scheduled', '2030-06-16T00:00:00Z', null),
      row('ended', '2030-06-01T00:00:00Z', '2030-06-15T00:00:00Z'),
    ]);

    const feed = await fetchPublishedAnnouncements(env, 'w1');
    expect(feed.map((a) => a.id)).toEqual(['live-null-window', 'live-bounded']);
  });

  it('encodes the window filter into the query so limits apply to eligible rows', async () => {
    const calls = stubRows([]);
    await fetchPublishedAnnouncements(env, 'w1');
    const url = calls[0] ?? '';
    expect(url).toContain('published=eq.true');
    expect(url).toContain('starts_at.is.null');
    expect(url).toContain('starts_at.lte.');
    expect(url).toContain('ends_at.is.null');
    expect(url).toContain('ends_at.gt.');
    expect(url).toContain('select=id,title,content,sort_order,starts_at,ends_at');
  });

  it('keeps rows without window fields (legacy pre-0010 projection shape)', async () => {
    stubRows([{ id: 'legacy', title: 'T', content: 'C', sort_order: 0 }]);
    const feed = await fetchPublishedAnnouncements(env, 'w1');
    expect(feed.map((a) => a.id)).toEqual(['legacy']);
  });

  it('falls back to the legacy query when the window columns do not exist yet', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL) => {
        calls.push(String(url));
        if (calls.length === 1) {
          return {
            ok: false,
            status: 400,
            json: async () => ({
              code: '42703',
              message: 'column announcements.starts_at does not exist',
            }),
          } as Response;
        }
        return {
          ok: true,
          status: 200,
          json: async () => [{ id: 'legacy', title: 'T', content: 'C', sort_order: 0 }],
        } as Response;
      }),
    );

    const feed = await fetchPublishedAnnouncements(env, 'w1');
    expect(feed.map((a) => a.id)).toEqual(['legacy']);
    expect(calls).toHaveLength(2);
    // The retry drops both the window projection and the window filter.
    expect(calls[1]).toContain('select=id,title,content,sort_order');
    expect(calls[1]).not.toContain('starts_at');
    expect(calls[1]).not.toContain('and=');
  });

  it('does not retry ordinary PostgREST failures as pre-migration skew', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL) => {
        calls.push(String(url));
        return {
          ok: false,
          status: 400,
          json: async () => ({ code: 'PGRST100', message: 'malformed query' }),
        } as Response;
      }),
    );
    await expect(fetchPublishedAnnouncements(env, 'w1')).rejects.toThrow(
      /fetchPublishedAnnouncements failed: 400/,
    );
    expect(calls).toHaveLength(1);
  });
});
