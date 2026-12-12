import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { listUsageViews } from './usage.js';

const row = { widget_id: 'w1', usage_date: '2026-06-01', view_count: 4_000 };

function fakeClient() {
  const rpc = vi.fn();
  return { client: { rpc } as unknown as SupabaseClient, rpc };
}

describe('usage data-access', () => {
  it('maps daily totals and forwards widget and UTC day filters', async () => {
    const { client, rpc } = fakeClient();
    rpc.mockResolvedValue({ data: [row], error: null });

    await expect(
      listUsageViews(client, { widgetId: 'w1', sinceDay: '2026-06-01' }),
    ).resolves.toEqual([{ widgetId: 'w1', occurredAt: '2026-06-01T00:00:00Z', views: 4_000 }]);
    expect(rpc).toHaveBeenCalledExactlyOnceWith('list_widget_usage_days', {
      p_widget_id: 'w1',
      p_since: '2026-06-01',
      p_after_widget: undefined,
      p_after_day: undefined,
    });
  });

  it('loads all pages, including multiple widgets on the same date', async () => {
    const { client, rpc } = fakeClient();
    const rows = Array.from({ length: 1_005 }, (_, index) => ({
      ...row,
      widget_id: `w${index.toString().padStart(4, '0')}`,
    }));
    rpc
      .mockResolvedValueOnce({ data: rows.slice(0, 500), error: null })
      .mockResolvedValueOnce({ data: rows.slice(500, 1_000), error: null })
      .mockResolvedValueOnce({ data: rows.slice(1_000), error: null });

    const views = await listUsageViews(client);
    expect(views.map((view) => view.widgetId)).toEqual(rows.map((item) => item.widget_id));
    expect(rpc).toHaveBeenNthCalledWith(2, 'list_widget_usage_days', {
      p_widget_id: undefined,
      p_since: undefined,
      p_after_widget: 'w0499',
      p_after_day: row.usage_date,
    });
    expect(rpc).toHaveBeenCalledTimes(3);
  });

  it('returns an empty array when no buckets are visible', async () => {
    const { client, rpc } = fakeClient();
    rpc.mockResolvedValue({ data: [], error: null });
    await expect(listUsageViews(client)).resolves.toEqual([]);
  });

  it('fails the whole read when a later page fails', async () => {
    const { client, rpc } = fakeClient();
    rpc
      .mockResolvedValueOnce({ data: Array.from({ length: 500 }, () => row), error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'permission denied' } });
    await expect(listUsageViews(client)).rejects.toThrow(/permission denied/);
  });
});
