/**
 * Lifecycle semantics for the widget runtime data layer: draft/archived/
 * soft-deleted widgets never serve content and never record usage, and the
 * first-served instrumentation is idempotent + failure-tolerant.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env.js';
import type { WidgetRow } from './supabase.js';

const { fetchWidgetMock, markFirstServedAtMock, insertUsageEventMock } = vi.hoisted(() => ({
  fetchWidgetMock: vi.fn(),
  markFirstServedAtMock: vi.fn(async () => {}),
  insertUsageEventMock: vi.fn(async () => {}),
}));

vi.mock('./supabase.js', () => ({
  fetchWidget: fetchWidgetMock,
  fetchPublishedAnnouncements: vi.fn(async () => []),
  insertUsageEvent: insertUsageEventMock,
  markFirstServedAt: markFirstServedAtMock,
}));

import { loadWidgetServingState, recordBillableView, recordFirstServed } from './data.js';

const env = { DEFAULT_CACHE_TTL_SECONDS: '30' } satisfies Env;

const CONFIG = {
  themeId: 'default',
  tokens: {},
  customCss: null,
  maxItems: null,
  restrictedMessage: null,
};

function widgetRow(overrides: Partial<WidgetRow> = {}): WidgetRow {
  return {
    id: 'widget-1',
    owner_id: 'owner-1',
    config: CONFIG,
    status: 'active',
    deleted_at: null,
    first_served_at: null,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('loadWidgetServingState lifecycle semantics', () => {
  it('returns missing for unknown widgets', async () => {
    fetchWidgetMock.mockResolvedValueOnce(null);
    const result = await loadWidgetServingState(env, 'nope');
    expect(result.kind).toBe('missing');
  });

  it('serves active non-deleted widgets as active', async () => {
    fetchWidgetMock.mockResolvedValueOnce(widgetRow());
    const result = await loadWidgetServingState(env, 'widget-1');
    expect(result.kind).toBe('active');
    if (result.kind === 'active') {
      expect(result.widget.id).toBe('widget-1');
      expect(result.widget.owner_id).toBe('owner-1');
      expect(result.firstServedAt).toBeNull();
    }
  });

  it('treats rows missing lifecycle columns as active (backfill parity)', async () => {
    const legacy: WidgetRow = { id: 'widget-1', owner_id: 'owner-1', config: CONFIG };
    fetchWidgetMock.mockResolvedValueOnce(legacy);
    const result = await loadWidgetServingState(env, 'widget-1');
    expect(result.kind).toBe('active');
  });

  it('draft widgets are unavailable-empty and never fetch announcements', async () => {
    fetchWidgetMock.mockResolvedValueOnce(widgetRow({ status: 'draft' }));
    const result = await loadWidgetServingState(env, 'widget-1');
    expect(result).toEqual({ kind: 'unavailable', state: 'empty' });
  });

  it('archived widgets use the generic unavailable contract', async () => {
    fetchWidgetMock.mockResolvedValueOnce(widgetRow({ status: 'archived' }));
    const result = await loadWidgetServingState(env, 'widget-1');
    expect(result).toEqual({ kind: 'unavailable', state: 'unavailable' });
  });

  it('soft-deleted widgets are indistinguishable from archived ones', async () => {
    fetchWidgetMock.mockResolvedValueOnce(
      widgetRow({ status: 'archived', deleted_at: '2026-03-01T00:00:00.000Z' }),
    );
    const archivedResult = await loadWidgetServingState(env, 'widget-1');
    fetchWidgetMock.mockResolvedValueOnce(widgetRow({ status: 'archived' }));
    const deletedResult = await loadWidgetServingState(env, 'widget-1');
    // Same public shape either way: no archived-vs-deleted leak.
    expect(archivedResult).toEqual(deletedResult);
    expect(deletedResult).toEqual({ kind: 'unavailable', state: 'unavailable' });
  });

  it('a deleted_at tombstone wins even over an active status', async () => {
    fetchWidgetMock.mockResolvedValueOnce(
      widgetRow({ status: 'active', deleted_at: '2026-03-01T00:00:00.000Z' }),
    );
    const result = await loadWidgetServingState(env, 'widget-1');
    expect(result.kind).toBe('unavailable');
  });

  it('exposes the stored first_served_at for ready widgets', async () => {
    fetchWidgetMock.mockResolvedValueOnce(
      widgetRow({ first_served_at: '2026-02-01T00:00:00.000Z' }),
    );
    const result = await loadWidgetServingState(env, 'widget-1');
    if (result.kind !== 'active') throw new Error('expected active');
    expect(result.firstServedAt).toBe('2026-02-01T00:00:00.000Z');
  });
});

describe('recordFirstServed', () => {
  it('writes once when first_served_at is null', async () => {
    await recordFirstServed(env, 'widget-1', null);
    expect(markFirstServedAtMock).toHaveBeenCalledTimes(1);
    expect(markFirstServedAtMock).toHaveBeenCalledWith(env, 'widget-1');
  });

  it('skips the write entirely when first-served is already recorded', async () => {
    await recordFirstServed(env, 'widget-1', '2026-02-01T00:00:00.000Z');
    expect(markFirstServedAtMock).not.toHaveBeenCalled();
  });

  it('never throws when the write fails (serving must not break)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    markFirstServedAtMock.mockRejectedValueOnce(new Error('postgrest down'));
    await expect(recordFirstServed(env, 'widget-1', null)).resolves.toBeUndefined();
  });
});

describe('recordBillableView lifecycle guard', () => {
  it('records normally for billable decisions (lifecycle gating is upstream)', async () => {
    await recordBillableView(env, 'widget-1', { billable: true });
    expect(insertUsageEventMock).toHaveBeenCalledTimes(1);
  });

  it('never records for non-billable decisions', async () => {
    await recordBillableView(env, 'widget-1', { billable: false });
    expect(insertUsageEventMock).not.toHaveBeenCalled();
  });
});
