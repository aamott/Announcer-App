import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  cloneWidget,
  countOwnedWidgets,
  createWidget,
  defaultWidgetConfig,
  deleteWidget,
  getWidget,
  listWidgets,
  renameWidget,
  updateWidgetConfig,
} from './widgets.js';
import type { WidgetRow } from './mappers.js';

function row(overrides: Partial<WidgetRow> = {}): WidgetRow {
  return {
    id: 'w1',
    owner_id: 'u1',
    type: 'announcement',
    name: 'Main',
    config: defaultWidgetConfig(),
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

/**
 * Minimal chainable fake of the supabase-js query builder. Each terminal call
 * resolves to the configured `result`; chain methods return `this` so the call
 * order under test matches the real builder.
 */
function fakeClient(result: Record<string, unknown>) {
  const builder: Record<string, unknown> = {};
  const chain = () => builder;
  for (const m of ['select', 'eq', 'order', 'insert', 'update', 'delete']) {
    builder[m] = vi.fn(chain);
  }
  builder['single'] = vi.fn(async () => result);
  builder['maybeSingle'] = vi.fn(async () => result);
  // `delete().eq()` and `order()` are awaited directly, so the builder is thenable.
  builder['then'] = (resolve: (v: unknown) => unknown) => resolve(result);
  const from = vi.fn(() => builder);
  return { client: { from } as unknown as SupabaseClient, from, builder };
}

describe('widget data-access', () => {
  it('lists widgets mapped to camelCase', async () => {
    const { client, from } = fakeClient({ data: [row(), row({ id: 'w2' })], error: null });
    const widgets = await listWidgets(client);
    expect(from).toHaveBeenCalledWith('widgets');
    expect(widgets).toHaveLength(2);
    expect(widgets[0]?.ownerId).toBe('u1');
  });

  it('returns null when a widget is not found', async () => {
    const { client } = fakeClient({ data: null, error: null });
    expect(await getWidget(client, 'missing')).toBeNull();
  });

  it('maps a found widget', async () => {
    const { client } = fakeClient({ data: row({ name: 'Found' }), error: null });
    const widget = await getWidget(client, 'w1');
    expect(widget?.name).toBe('Found');
  });

  it('counts owned widgets', async () => {
    const { client, builder } = fakeClient({ count: 3, error: null });
    expect(await countOwnedWidgets(client, 'u1')).toBe(3);
    expect(builder['eq']).toHaveBeenCalledWith('owner_id', 'u1');
  });

  it('creates a widget with default config when none provided', async () => {
    const { client, builder } = fakeClient({ data: row(), error: null });
    await createWidget(client, { ownerId: 'u1', name: 'Main' });
    expect(builder['insert']).toHaveBeenCalledWith(
      expect.objectContaining({ owner_id: 'u1', name: 'Main', type: 'announcement' }),
    );
  });

  it('renames a widget', async () => {
    const { client, builder } = fakeClient({ data: row({ name: 'Renamed' }), error: null });
    const widget = await renameWidget(client, 'w1', 'Renamed');
    expect(widget.name).toBe('Renamed');
    expect(builder['update']).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Renamed' }),
    );
  });

  it('updates a widget config (Design tab)', async () => {
    const newConfig = { themeId: 'midnight', tokens: { accentColor: '#fff' }, customCss: 'a{}', customHtml: null, maxItems: null };
    const { client, builder } = fakeClient({ data: row({ config: newConfig }), error: null });
    const widget = await updateWidgetConfig(client, 'w1', newConfig);
    expect(widget.config).toEqual(newConfig);
    expect(builder['update']).toHaveBeenCalledWith(expect.objectContaining({ config: newConfig }));
    expect(builder['eq']).toHaveBeenCalledWith('id', 'w1');
  });

  it('deletes a widget', async () => {
    const { client, builder } = fakeClient({ error: null });
    await deleteWidget(client, 'w1');
    expect(builder['delete']).toHaveBeenCalled();
    expect(builder['eq']).toHaveBeenCalledWith('id', 'w1');
  });

  it('clones a widget with a "Copy of" name and copied config', async () => {
    const { client, builder } = fakeClient({
      data: row({ name: 'Source', config: { ...defaultWidgetConfig(), themeId: 'dark' } }),
      error: null,
    });
    await cloneWidget(client, 'w1', 'u2');
    expect(builder['insert']).toHaveBeenCalledWith(
      expect.objectContaining({
        owner_id: 'u2',
        name: 'Copy of Source',
        config: expect.objectContaining({ themeId: 'dark' }),
      }),
    );
  });

  it('throws a descriptive error when Supabase reports one', async () => {
    const { client } = fakeClient({ data: null, error: { message: 'permission denied' } });
    await expect(listWidgets(client)).rejects.toThrow(/permission denied/);
  });
});
