import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { listUsageViews } from './usage.js';

/**
 * Minimal chainable fake of the supabase-js query builder. Chain methods return
 * `this`; the builder is thenable so an awaited query resolves to `result`.
 */
function fakeClient(result: Record<string, unknown>) {
  const builder: Record<string, unknown> = {};
  const chain = () => builder;
  for (const m of ['select', 'eq', 'gte', 'order']) {
    builder[m] = vi.fn(chain);
  }
  builder['then'] = (resolve: (v: unknown) => unknown) => resolve(result);
  const from = vi.fn(() => builder);
  return { client: { from } as unknown as SupabaseClient, from, builder };
}

describe('usage data-access', () => {
  it('lists usage events mapped to a slim camelCase shape', async () => {
    const { client, from } = fakeClient({
      data: [
        { widget_id: 'w1', occurred_at: '2026-06-01T00:00:00Z', view_count: 3 },
        { widget_id: 'w2', occurred_at: '2026-06-02T00:00:00Z', view_count: 5 },
      ],
      error: null,
    });
    const views = await listUsageViews(client);
    expect(from).toHaveBeenCalledWith('usage_events');
    expect(views).toEqual([
      { widgetId: 'w1', occurredAt: '2026-06-01T00:00:00Z', views: 3 },
      { widgetId: 'w2', occurredAt: '2026-06-02T00:00:00Z', views: 5 },
    ]);
  });

  it('returns an empty array when there is no data', async () => {
    const { client } = fakeClient({ data: null, error: null });
    expect(await listUsageViews(client)).toEqual([]);
  });

  it('filters by widget id when scoped to a single widget', async () => {
    const { client, builder } = fakeClient({ data: [], error: null });
    await listUsageViews(client, { widgetId: 'w1' });
    expect(builder['eq']).toHaveBeenCalledWith('widget_id', 'w1');
  });

  it('applies a since lower bound when provided', async () => {
    const { client, builder } = fakeClient({ data: [], error: null });
    await listUsageViews(client, { since: '2026-06-01T00:00:00Z' });
    expect(builder['gte']).toHaveBeenCalledWith('occurred_at', '2026-06-01T00:00:00Z');
  });

  it('throws a descriptive error when Supabase reports one', async () => {
    const { client } = fakeClient({ data: null, error: { message: 'permission denied' } });
    await expect(listUsageViews(client)).rejects.toThrow(/permission denied/);
  });
});
