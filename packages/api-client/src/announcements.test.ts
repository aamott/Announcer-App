import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncement,
  listAnnouncements,
  updateAnnouncement,
} from './announcements.js';
import type { AnnouncementRow } from './mappers.js';

function row(overrides: Partial<AnnouncementRow> = {}): AnnouncementRow {
  return {
    id: 'a1',
    widget_id: 'w1',
    title: 'Launch day',
    content: 'We shipped it.',
    published: true,
    sort_order: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

/**
 * Minimal chainable fake of the supabase-js query builder. Terminal calls
 * (`single`/`maybeSingle`) and awaited chains (`order`/`delete().eq()`) resolve
 * to the configured `result`; chain methods return the builder so the call order
 * under test matches the real builder. Mirrors the fake in `widgets.test.ts`.
 */
function fakeClient(result: Record<string, unknown>) {
  const builder: Record<string, unknown> = {};
  const chain = () => builder;
  for (const m of ['select', 'eq', 'is', 'order', 'insert', 'update', 'delete']) {
    builder[m] = vi.fn(chain);
  }
  builder['single'] = vi.fn(async () => result);
  builder['maybeSingle'] = vi.fn(async () => result);
  // `order()` and `delete().eq()` are awaited directly, so the builder is thenable.
  builder['then'] = (resolve: (v: unknown) => unknown) => resolve(result);
  const from = vi.fn(() => builder);
  return { client: { from } as unknown as SupabaseClient, from, builder };
}

describe('announcement data-access', () => {
  it.each(['version-before-edit', null])(
    'rejects an update from a stale revision (%s)',
    async (expected) => {
      const { client, builder } = fakeClient({ data: null, error: null });
      await expect(
        updateAnnouncement(client, 'a1', { published: false }, expected),
      ).rejects.toMatchObject({
        name: 'AnnouncementConflictError',
      });
      expect(builder[expected ? 'eq' : 'is']).toHaveBeenCalledWith('agent_revision', expected);
      expect(builder['maybeSingle']).toHaveBeenCalledOnce();
    },
  );
  it('lists announcements mapped to camelCase', async () => {
    const { client, from } = fakeClient({ data: [row(), row({ id: 'a2' })], error: null });
    const items = await listAnnouncements(client);
    expect(from).toHaveBeenCalledWith('announcements');
    expect(items).toHaveLength(2);
    expect(items[0]?.widgetId).toBe('w1');
    expect(items[0]?.sortOrder).toBe(0);
  });

  it('filters the list by widget when a widgetId is given', async () => {
    const { client, builder } = fakeClient({ data: [row()], error: null });
    await listAnnouncements(client, 'w42');
    expect(builder['eq']).toHaveBeenCalledWith('widget_id', 'w42');
  });

  it('does not filter by widget when no widgetId is given', async () => {
    const { client, builder } = fakeClient({ data: [], error: null });
    await listAnnouncements(client);
    expect(builder['eq']).not.toHaveBeenCalled();
  });

  it('returns null when an announcement is not found', async () => {
    const { client } = fakeClient({ data: null, error: null });
    expect(await getAnnouncement(client, 'missing')).toBeNull();
  });

  it('creates an announcement with only the provided columns', async () => {
    const { client, builder } = fakeClient({ data: row(), error: null });
    await createAnnouncement(client, { widgetId: 'w1', title: 'Hi', content: 'Body' });
    expect(builder['insert']).toHaveBeenCalledWith({
      widget_id: 'w1',
      title: 'Hi',
      content: 'Body',
    });
  });

  it('creates an announcement including optional publish + ordering', async () => {
    const { client, builder } = fakeClient({ data: row(), error: null });
    await createAnnouncement(client, {
      widgetId: 'w1',
      title: 'Hi',
      content: 'Body',
      published: false,
      sortOrder: 5,
    });
    expect(builder['insert']).toHaveBeenCalledWith(
      expect.objectContaining({ published: false, sort_order: 5 }),
    );
  });

  it('updates only the patched fields and refreshes updated_at', async () => {
    const { client, builder } = fakeClient({ data: row({ title: 'New' }), error: null });
    const updated = await updateAnnouncement(client, 'a1', { title: 'New' });
    expect(updated.title).toBe('New');
    const patch = (builder['update'] as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(patch['title']).toBe('New');
    expect(patch['content']).toBeUndefined();
    expect(patch['updated_at']).toBeTypeOf('string');
  });

  it('carries scheduling window fields through create, update, and mapping', async () => {
    const startsAt = '2030-01-01T00:00:00Z';
    const endsAt = '2030-01-02T00:00:00Z';
    const { client, builder } = fakeClient({
      data: row({ starts_at: startsAt, ends_at: endsAt }),
      error: null,
    });
    const created = await createAnnouncement(client, {
      widgetId: 'w1',
      title: 'Hi',
      content: 'Body',
      startsAt,
      endsAt,
    });
    expect(builder['insert']).toHaveBeenCalledWith(
      expect.objectContaining({ starts_at: startsAt, ends_at: endsAt }),
    );
    // The snake_case row columns map to the camelCase domain fields.
    expect(created.startsAt).toBe(startsAt);
    expect(created.endsAt).toBe(endsAt);

    await updateAnnouncement(client, 'a1', { startsAt: null, endsAt });
    const patch = (builder['update'] as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    // null CLEARS the bound; omitted keys stay untouched.
    expect(patch['starts_at']).toBeNull();
    expect(patch['ends_at']).toBe(endsAt);
  });

  it('maps rows without window columns (pre-0010 fixtures) to null windows', async () => {
    const legacy = row();
    delete legacy.starts_at;
    delete legacy.ends_at;
    const { client } = fakeClient({ data: [legacy], error: null });
    const items = await listAnnouncements(client);
    expect(items[0]?.startsAt).toBeNull();
    expect(items[0]?.endsAt).toBeNull();
  });

  it('deletes an announcement by id', async () => {
    const { client, builder } = fakeClient({ error: null });
    await deleteAnnouncement(client, 'a1');
    expect(builder['delete']).toHaveBeenCalled();
    expect(builder['eq']).toHaveBeenCalledWith('id', 'a1');
  });

  it('throws a descriptive error when Supabase reports one', async () => {
    const { client } = fakeClient({ data: null, error: { message: 'permission denied' } });
    await expect(listAnnouncements(client)).rejects.toThrow(/permission denied/);
  });
});
