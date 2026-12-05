/**
 * Shared tombstone immutability guard for customer-facing widget mutations.
 * Soft-deleted widgets remain readable internally for history and operator
 * restoration, but customers receive one consistent 409 conflict contract.
 */

/** Single visitor/API-owner-facing message for attempts to mutate a tombstone. */
export const TOMBSTONE_CONFLICT_MESSAGE =
  'This widget has been deleted and can no longer be modified. Contact support for restoration.';

/** A handler failure for attempts to mutate a soft-deleted widget. */
export class TombstoneConflictError extends Error {
  readonly status = 409;

  constructor() {
    super(TOMBSTONE_CONFLICT_MESSAGE);
    this.name = 'TombstoneConflictError';
  }
}

/**
 * Throws the shared 409 conflict when a widget has been soft-deleted.
 *
 * @param widget - Any widget-shaped record exposing the tombstone timestamp.
 * @throws {TombstoneConflictError} When `deletedAt` is set.
 */
export function assertNotTombstoned(widget: { readonly deletedAt: string | null }): void {
  if (widget.deletedAt) throw new TombstoneConflictError();
}
