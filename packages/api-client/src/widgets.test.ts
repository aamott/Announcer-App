import { describe, expect, it, vi } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  cloneWidget,
  countOwnedWidgets,
  createWidget,
  defaultWidgetConfig,
  getWidget,
  listWidgets,
  listWidgetRoleAssignments,
  renameWidget,
  updateWidgetConfig,
  saveReviewedWidgetConfig,
  WidgetConfigConflictError,
} from './widgets.js';
import type { WidgetConfig } from '@announceit/types';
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
  for (const m of ['select', 'eq', 'is', 'order', 'insert', 'update', 'delete']) {
    builder[m] = vi.fn(chain);
  }
  builder['single'] = vi.fn(async () => result);
  builder['maybeSingle'] = vi.fn(async () => result);
  // `delete().eq()` and `order()` are awaited directly, so the builder is thenable.
  builder['then'] = (resolve: (v: unknown) => unknown) => resolve(result);
  const from = vi.fn(() => builder);
  return { client: { from } as unknown as SupabaseClient, from, builder };
}

/**
 * Stateful CAS fake for config writes. It models the two operations the merge
 * helper needs: an update that succeeds only when the JSON compare token still
 * matches, and a subsequent detail read of the latest upstream row.
 */
function fakeConfigCasClient(initialConfig: WidgetConfig) {
  let current = row({ config: initialConfig });
  const writtenConfigs: WidgetConfig[] = [];

  const client = {
    from: vi.fn(() => fakeClient({ data: current, error: null }).builder),
    rpc: vi.fn(
      (
        name: string,
        args: { p_widget_id: string; p_expected_config: WidgetConfig; p_config: WidgetConfig },
      ) => {
        expect(name).toBe('update_widget_config');
        return {
          select: () => ({
            maybeSingle: async () => {
              writtenConfigs.push(args.p_config);
              if (
                args.p_widget_id !== current.id ||
                JSON.stringify(args.p_expected_config) !== JSON.stringify(current.config)
              ) {
                return { data: null, error: null };
              }
              current = { ...current, config: args.p_config };
              return { data: current, error: null };
            },
          }),
        };
      },
    ),
  } as unknown as SupabaseClient;

  return {
    client,
    writtenConfigs,
    writeUpstream(config: WidgetConfig) {
      current = { ...current, config };
    },
    currentConfig: () => current.config,
  };
}

/** Fake client with independent thenable builders for the two role-resolution tables. */
function fakeRoleClient(
  ownedResult: Record<string, unknown>,
  collaboratorResult: Record<string, unknown>,
) {
  const makeBuilder = (result: Record<string, unknown>) => {
    const builder: Record<string, unknown> = {};
    const chain = () => builder;
    builder['select'] = vi.fn(chain);
    builder['eq'] = vi.fn(chain);
    builder['is'] = vi.fn(chain);
    builder['then'] = (resolve: (value: unknown) => unknown) => resolve(result);
    return builder;
  };
  const ownedBuilder = makeBuilder(ownedResult);
  const collaboratorBuilder = makeBuilder(collaboratorResult);
  const from = vi.fn((table: string) => (table === 'widgets' ? ownedBuilder : collaboratorBuilder));
  return {
    client: { from } as unknown as SupabaseClient,
    from,
    ownedBuilder,
    collaboratorBuilder,
  };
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
      expect.objectContaining({
        owner_id: 'u1',
        name: 'Main',
        type: 'announcement',
        config: expect.objectContaining({ includeUpTo: 15, placement: 'inline' }),
      }),
    );
  });

  it('renames a widget', async () => {
    const { client, builder } = fakeClient({ data: row({ name: 'Renamed' }), error: null });
    const widget = await renameWidget(client, 'w1', 'Renamed');
    expect(widget.name).toBe('Renamed');
    expect(builder['update']).toHaveBeenCalledWith(expect.objectContaining({ name: 'Renamed' }));
    expect(builder['is']).toHaveBeenCalledWith('deleted_at', null);
  });

  it('updates a large designer config using a bounded URL and a JSON request body', async () => {
    const base = {
      ...defaultWidgetConfig(),
      customCss: '.thing { color: red; }\n'.repeat(270),
      legacyKey: 'keep',
    };
    const patch = { themeId: 'midnight', tokens: { accentColor: '#fff' }, customCss: 'a{}' };
    const newConfig = { ...base, ...patch };
    const fetch = vi.fn<typeof globalThis.fetch>(async () =>
      Response.json([row({ config: newConfig })]),
    );
    const client = createClient('https://supabase.test', 'anon-key', { global: { fetch } });
    const widget = await updateWidgetConfig(client, 'w1', patch, base);
    expect(widget.config).toEqual(newConfig);
    const [url, request] = fetch.mock.calls[0] ?? [];
    expect(String(url)).toMatch(
      /^https:\/\/supabase\.test\/rest\/v1\/rpc\/update_widget_config\?select=/,
    );
    expect(String(url).length).toBeLessThan(300);
    expect(request?.method).toBe('POST');
    expect(JSON.parse(String(request?.body))).toEqual({
      p_widget_id: 'w1',
      p_expected_config: base,
      p_config: newConfig,
    });
  });

  it('preserves concurrent upstream fields while reapplying only the caller-owned patch', async () => {
    const base = defaultWidgetConfig();
    const upstream = {
      ...base,
      themeId: 'midnight',
      tokens: { accentColor: '#123456' },
      customCss: '.x{color:red}',
    };
    const desiredSettingsPatch = { restrictedMessage: 'Paused' };
    const fixture = fakeConfigCasClient(base);

    // Simulate a designer save landing after Settings loaded but before its
    // first write. The first CAS loses, the helper refetches, and the retry
    // must carry the upstream design forward rather than resurrecting base.
    fixture.writeUpstream(upstream);
    const saved = await updateWidgetConfig(fixture.client, 'w1', desiredSettingsPatch, base);

    expect(fixture.writtenConfigs).toHaveLength(2);
    expect(saved.config).toEqual({ ...upstream, restrictedMessage: 'Paused' });
    expect(fixture.currentConfig()).toEqual(saved.config);
  });

  it('preserves an upstream settings edit and unknown config keys on a designer retry', async () => {
    const base = { ...defaultWidgetConfig(), legacyKey: 'old' };
    const desiredDesignPatch = { themeId: 'midnight' };
    const upstream = { ...base, restrictedMessage: 'Usage is paused', legacyKey: 'updated' };
    const fixture = fakeConfigCasClient(base);

    fixture.writeUpstream(upstream);
    const saved = await updateWidgetConfig(fixture.client, 'w1', desiredDesignPatch, base);

    expect(saved.config).toEqual({ ...upstream, themeId: 'midnight' });
  });

  it('saves a reviewed style once and rejects a stale review without retrying', async () => {
    const base = defaultWidgetConfig();
    const fixture = fakeConfigCasClient(base);
    const style = { customCss: '.announceit-widget{color:purple}' };
    const saved = await saveReviewedWidgetConfig(fixture.client, 'w1', style, base);
    expect(saved.config).toEqual({ ...base, ...style });
    await expect(
      saveReviewedWidgetConfig(fixture.client, 'w1', { customCss: 'p{color:red}' }, base),
    ).rejects.toThrow(WidgetConfigConflictError);
    expect(fixture.writtenConfigs).toHaveLength(2);
    expect(fixture.currentConfig()).toEqual(saved.config);
  });

  it('exposes no browser hard-delete path (soft delete is API-worker only)', async () => {
    // Migration 0009 revoked the browser DELETE privilege: deletion is a
    // soft-delete tombstone written by the trusted API worker. There must be
    // no data-access helper that hard-deletes rows (and their cascade of
    // usage/billing/audit history) directly through PostgREST.
    const widgetsModule = await import('./widgets.js');
    expect('deleteWidget' in widgetsModule).toBe(false);
  });

  it('filters soft-deleted tombstones out of list queries (fail closed)', async () => {
    const { client, builder } = fakeClient({ data: [row()], error: null });
    await listWidgets(client);
    expect(builder['is']).toHaveBeenCalledWith('deleted_at', null);
  });

  it('filters soft-deleted tombstones out of detail queries', async () => {
    const { client, builder } = fakeClient({ data: row(), error: null });
    await getWidget(client, 'w1');
    expect(builder['is']).toHaveBeenCalledWith('deleted_at', null);
  });

  it('excludes soft-deleted widgets from the owned-widget cap count', async () => {
    const { client, builder } = fakeClient({ count: 3, error: null });
    await countOwnedWidgets(client, 'u1');
    expect(builder['is']).toHaveBeenCalledWith('deleted_at', null);
  });

  it('selects the lifecycle columns so status/deletedAt/firstServedAt map', async () => {
    const { client, builder } = fakeClient({ data: [row()], error: null });
    await listWidgets(client);
    const selectArg = (builder['select'] as ReturnType<typeof vi.fn>).mock.calls[0]?.[0];
    expect(selectArg).toContain('status');
    expect(selectArg).toContain('deleted_at');
    expect(selectArg).toContain('first_served_at');
  });

  it('maps lifecycle columns to camelCase domain fields', async () => {
    const { client } = fakeClient({
      data: row({
        status: 'archived',
        deleted_at: '2026-03-01T00:00:00Z',
        first_served_at: '2026-02-01T00:00:00Z',
      }),
      error: null,
    });
    const widget = await getWidget(client, 'w1');
    expect(widget?.status).toBe('archived');
    expect(widget?.deletedAt).toBe('2026-03-01T00:00:00Z');
    expect(widget?.firstServedAt).toBe('2026-02-01T00:00:00Z');
  });

  it('defaults missing lifecycle columns to active/live (pre-migration rows)', async () => {
    const { client } = fakeClient({ data: row(), error: null });
    const widget = await getWidget(client, 'w1');
    expect(widget?.status).toBe('active');
    expect(widget?.deletedAt).toBeNull();
    expect(widget?.firstServedAt).toBeNull();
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

  it('batch-resolves owner and accepted collaborator roles without pending invitations', async () => {
    const { client, from, ownedBuilder, collaboratorBuilder } = fakeRoleClient(
      { data: [{ id: 'w-owned' }], error: null },
      {
        data: [
          { widget_id: 'w-editor', role: 'editor', accepted: true },
          { widget_id: 'w-viewer', role: 'viewer', accepted: true },
          { widget_id: 'w-pending', role: 'announcement_manager', accepted: false },
        ],
        error: null,
      },
    );

    const resolved = await listWidgetRoleAssignments(client, 'u1');
    expect(resolved).toEqual(
      expect.arrayContaining([
        { widgetId: 'w-owned', role: 'owner' },
        { widgetId: 'w-editor', role: 'editor' },
        { widgetId: 'w-viewer', role: 'viewer' },
      ]),
    );
    expect(resolved).toHaveLength(3);
    expect(resolved.find((r) => r.widgetId === 'w-pending')).toBeUndefined();
    expect(from).toHaveBeenCalledWith('widgets');
    expect(from).toHaveBeenCalledWith('widget_collaborators');
    expect(ownedBuilder['eq']).toHaveBeenCalledWith('owner_id', 'u1');
    expect(collaboratorBuilder['eq']).toHaveBeenCalledWith('user_id', 'u1');
    expect(collaboratorBuilder['select']).toHaveBeenCalledWith(
      expect.stringContaining('widgets!inner(deleted_at)'),
    );
    // Tombstone filtering happens in the same bounded query — no per-widget fanout.
    expect(collaboratorBuilder['is']).toHaveBeenCalledWith('widgets.deleted_at', null);
  });

  it('keeps ownership authoritative when a stale collaborator row exists', async () => {
    const { client } = fakeRoleClient(
      { data: [{ id: 'w1' }], error: null },
      {
        data: [{ widget_id: 'w1', role: 'viewer', accepted: true }],
        error: null,
      },
    );

    await expect(listWidgetRoleAssignments(client, 'u1')).resolves.toEqual([
      { widgetId: 'w1', role: 'owner' },
    ]);
  });
});
