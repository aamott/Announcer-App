/**
 * Unit tests for the widget lifecycle handler: owner-only authorization,
 * strict input validation, the transition matrix, tombstone immutability,
 * and rejected writes. Database tests cover atomic audit logging.
 */
import { describe, expect, it } from 'vitest';
import type { WidgetLifecycleAction, WidgetStatus } from '@announceit/types';
import { LifecycleError, transitionWidgetLifecycle, type LifecycleDeps } from './lifecycle.js';
import type { LifecycleStore, SetWidgetLifecycleInput } from './lifecycleStore.js';
import { TOMBSTONE_CONFLICT_MESSAGE } from './tombstone.js';

const OWNER = 'u-owner';
const EDITOR = 'u-editor';
const WIDGET = 'w1';
const NOW = new Date('2026-03-01T12:00:00.000Z');

interface MutableWidget {
  id: string;
  ownerId: string;
  status: WidgetStatus;
  deletedAt: string | null;
}

function setup(widget: Partial<MutableWidget> = {}) {
  const record: MutableWidget = {
    id: WIDGET,
    ownerId: OWNER,
    status: 'active',
    deletedAt: null,
    ...widget,
  };
  const writes: SetWidgetLifecycleInput[] = [];

  const store: LifecycleStore = {
    async getWidgetLifecycle(widgetId) {
      return widgetId === record.id ? { ...record } : null;
    },
    async setWidgetLifecycle(observed, update) {
      if (observed.id !== record.id) throw new Error('unexpected widget write');
      record.status = update.status;
      record.deletedAt = update.deletedAt;
      writes.push(update);
      return true;
    },
  };

  const deps: LifecycleDeps = { store, now: () => NOW };
  return { deps, record, writes };
}

async function act(
  deps: LifecycleDeps,
  action: WidgetLifecycleAction | 'bogus',
  actor: string = OWNER,
) {
  return transitionWidgetLifecycle(deps, actor, WIDGET, {
    action: action as WidgetLifecycleAction,
  });
}

describe('transitionWidgetLifecycle validation + authorization', () => {
  it('rejects invalid actions with a typed 400', async () => {
    const { deps } = setup();
    await expect(act(deps, 'bogus')).rejects.toMatchObject({
      name: 'LifecycleError',
      status: 400,
    });
  });

  it('rejects a missing body shape with a typed 400', async () => {
    const { deps } = setup();
    await expect(
      transitionWidgetLifecycle(deps, OWNER, WIDGET, {} as never),
    ).rejects.toBeInstanceOf(LifecycleError);
  });

  it('returns 404 for an unknown widget', async () => {
    const { deps } = setup();
    await expect(
      transitionWidgetLifecycle(deps, OWNER, 'missing-widget', { action: 'archive' }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('rejects non-owner collaborators even when they can edit content', async () => {
    const { deps, writes } = setup();
    await expect(act(deps, 'archive', EDITOR)).rejects.toMatchObject({ status: 403 });
    expect(writes).toHaveLength(0);
  });
});

describe('transitionWidgetLifecycle transitions', () => {
  it('publishes a draft widget to active', async () => {
    const { deps, record } = setup({ status: 'draft' });
    const result = await act(deps, 'activate');
    expect(result).toEqual({ widgetId: WIDGET, status: 'active', deletedAt: null });
    expect(record.status).toBe('active');
  });

  it('unpublishes an active widget to draft', async () => {
    const { deps, record } = setup({ status: 'active' });
    await act(deps, 'draft');
    expect(record.status).toBe('draft');
  });

  it('archives an active widget', async () => {
    const { deps, record } = setup({ status: 'active' });
    await act(deps, 'archive');
    expect(record.status).toBe('archived');
    expect(record.deletedAt).toBeNull();
  });

  it('restores an archived widget to active', async () => {
    const { deps, record } = setup({ status: 'archived' });
    const result = await act(deps, 'activate');
    expect(result.status).toBe('active');
    expect(record.status).toBe('active');
  });

  it('treats re-applying the current state as an audit-free no-op', async () => {
    const { deps, writes } = setup({ status: 'active' });
    const result = await act(deps, 'activate');
    expect(result.status).toBe('active');
    expect(writes).toHaveLength(0);
  });

  it('reports a concurrent change as a conflict', async () => {
    const { deps, record } = setup();
    deps.store.setWidgetLifecycle = async () => false;
    await expect(act(deps, 'draft')).rejects.toMatchObject({ status: 409 });
    expect(record.status).toBe('active');
  });
});

describe('transitionWidgetLifecycle soft delete', () => {
  it('archives and tombstones the widget', async () => {
    const { deps, record } = setup({ status: 'active' });
    const result = await act(deps, 'delete');
    expect(result).toEqual({
      widgetId: WIDGET,
      status: 'archived',
      deletedAt: NOW.toISOString(),
    });
    expect(record.status).toBe('archived');
    expect(record.deletedAt).toBe(NOW.toISOString());
  });

  it('preserves the row (never hard-deletes) so history survives', async () => {
    const { deps, record } = setup();
    await act(deps, 'delete');
    // The record still exists with all fields — only lifecycle columns changed.
    expect(record.id).toBe(WIDGET);
    expect(record.ownerId).toBe(OWNER);
  });

  it('rejects every further mutation once deleted', async () => {
    const { deps } = setup({ status: 'archived', deletedAt: NOW.toISOString() });
    for (const action of ['activate', 'draft', 'archive', 'delete'] as const) {
      await expect(act(deps, action)).rejects.toMatchObject({
        status: 409,
        message: TOMBSTONE_CONFLICT_MESSAGE,
      });
    }
  });
});
