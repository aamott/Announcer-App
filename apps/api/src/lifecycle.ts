/**
 * Widget lifecycle transitions (owner-only): activate/publish, unpublish to
 * draft, archive/restore, and the hidden soft-delete tombstone.
 *
 * Pure of the Workers runtime: depends only on an injected {@link LifecycleStore}
 * and clock, so it is unit-testable with in-memory fakes (see
 * `lifecycle.test.ts`).
 *
 * Authorization: the worker authenticates the caller and passes their user id
 * as `actorId`; this handler re-checks ownership server-side. The service role
 * never bypasses application authorization. Non-owner collaborators — even
 * editors who may change config/content — can never mutate lifecycle.
 *
 * Locked product semantics:
 *   - `delete` is a soft-delete tombstone (`archived` + `deleted_at`), never a
 *     hard delete: usage/billing/audit history is preserved and restoration
 *     requires operator help.
 *   - Once `deleted_at` is set, customer lifecycle endpoints reject ALL further
 *     mutation (operator restoration is out of scope here).
 */
import type {
  WidgetLifecycleAction,
  WidgetLifecycleRequest,
  WidgetLifecycleResponse,
  WidgetStatus,
} from '@announceit/types';
import { isWidgetLifecycleAction } from '@announceit/types';
import type { LifecycleStore } from './lifecycleStore.js';

/** A lifecycle handler failure carrying the HTTP status the worker returns. */
export class LifecycleError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'LifecycleError';
  }
}

/** Injected dependencies for the lifecycle handler. */
export interface LifecycleDeps {
  readonly store: LifecycleStore;
  /** Clock injection for deterministic timestamps (tests). */
  readonly now?: () => Date;
}

/** Target status for each non-delete transition action. */
const TARGET_STATUS: Record<Exclude<WidgetLifecycleAction, 'delete'>, WidgetStatus> = {
  activate: 'active',
  draft: 'draft',
  archive: 'archived',
};

/**
 * Applies an owner-initiated lifecycle transition to a widget.
 *
 * Transitions among the live states (`active`/`draft`/`archived`) are free
 * movement while the widget is not deleted — the matrix the product requires
 * (publish draft→active, active→draft/archived, archived→active restore) is a
 * subset, and the remaining moves (e.g. draft→archived) are equally coherent.
 * Re-applying the current state is an idempotent no-op (no audit noise).
 *
 * @throws {LifecycleError} 400 invalid action, 404 missing widget, 403
 *   non-owner, 409 already deleted (tombstones are immutable to customers).
 */
export async function transitionWidgetLifecycle(
  deps: LifecycleDeps,
  actorId: string,
  widgetId: string,
  body: WidgetLifecycleRequest,
): Promise<WidgetLifecycleResponse> {
  if (!body || !isWidgetLifecycleAction(body.action)) {
    throw new LifecycleError(
      'Invalid lifecycle action. Expected one of: activate, draft, archive, delete.',
      400,
    );
  }

  const widget = await deps.store.getWidgetLifecycle(widgetId);
  if (!widget) throw new LifecycleError('Widget not found.', 404);
  if (widget.ownerId !== actorId) {
    throw new LifecycleError('Only the owner can change the widget lifecycle.', 403);
  }
  if (widget.deletedAt) {
    throw new LifecycleError(
      'This widget has been deleted and can no longer be modified. Contact support for restoration.',
      409,
    );
  }

  const now = (deps.now ?? (() => new Date()))().toISOString();

  // Soft-delete: archive + tombstone in one mutation. Never hard-deletes, so
  // usage/billing/audit history is preserved by construction.
  if (body.action === 'delete') {
    await deps.store.setWidgetLifecycle(widgetId, { status: 'archived', deletedAt: now });
    await deps.store.insertAuditLog({
      widgetId,
      actorUserId: actorId,
      action: 'widget.changed',
      metadata: {
        lifecycle: { from: widget.status, to: 'archived', deleted: true },
      },
    });
    return { widgetId, status: 'archived', deletedAt: now };
  }

  const target = TARGET_STATUS[body.action];
  // Idempotent no-op: re-applying the current state succeeds without writes.
  if (widget.status === target) {
    return { widgetId, status: widget.status, deletedAt: null };
  }

  await deps.store.setWidgetLifecycle(widgetId, { status: target, deletedAt: null });
  await deps.store.insertAuditLog({
    widgetId,
    actorUserId: actorId,
    action: 'widget.changed',
    metadata: { lifecycle: { from: widget.status, to: target, deleted: false } },
  });
  return { widgetId, status: target, deletedAt: null };
}
