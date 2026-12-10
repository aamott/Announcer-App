/**
 * Safe client-error mapping for the atomic ownership-transfer RPC.
 *
 * The database raises stable machine-matchable markers; PostgreSQL/PostgREST
 * detail and hint text must never leak into API responses. Kept separate from
 * the HTTP handler because the marker table is a self-contained contract.
 */
import { PostgrestError } from './postgrest.js';

export interface TransferErrorShape {
  readonly status: number;
  readonly message: string;
  readonly code: string;
}

/** Status/message tuples keyed by their stable RPC marker. */
const TRANSFER_ERROR_STATUSES: Record<string, readonly [number, string]> = {
  ownership_transfer_invalid_input: [
    400,
    'A valid widget id, new owner user id, and confirmation are required.',
  ],
  ownership_transfer_not_confirmed: [400, 'Ownership transfer requires confirmation.'],
  ownership_transfer_target_is_current_owner: [400, 'That user already owns this widget.'],
  ownership_transfer_actor_not_owner: [403, 'Only the current owner can transfer ownership.'],
  ownership_transfer_widget_not_found: [404, 'Widget not found.'],
  ownership_transfer_target_user_not_found: [404, 'The new owner account was not found.'],
  ownership_transfer_widget_tombstoned: [
    409,
    'This widget has been deleted and can no longer be transferred.',
  ],
  ownership_transfer_target_not_accepted_collaborator: [
    409,
    'Ownership can only be transferred to an accepted collaborator.',
  ],
  ownership_transfer_widget_quota_exceeded: [
    409,
    "The new owner's plan cannot fit another widget. No ownership changes were made.",
  ],
  ownership_transfer_collaborator_quota_exceeded: [
    409,
    "The new owner's plan cannot fit this widget's current collaborators. No collaborators were removed.",
  ],
  ownership_transfer_conflict: [
    409,
    'Ownership transfer conflicted with another change. Reload and try again.',
  ],
};

/** Parses the stable marker raised by the atomic ownership-transfer RPC. */
function ownershipTransferMarker(err: unknown): string | null {
  if (!(err instanceof PostgrestError)) return null;
  let body: unknown;
  try {
    body = JSON.parse(err.body);
  } catch {
    return null;
  }
  if (typeof body !== 'object' || body === null) return null;
  const message = 'message' in body ? (body as { message?: unknown }).message : null;
  const code = 'code' in body ? (body as { code?: unknown }).code : null;
  if (typeof message === 'string' && message.startsWith('ownership_transfer_')) return message;
  if (
    code === '23505' ||
    code === '23503' ||
    code === '40P01' ||
    code === '55P03' ||
    (typeof message === 'string' && message.includes('tier_limit_exceeded'))
  ) {
    return 'ownership_transfer_conflict';
  }
  return null;
}

/** Maps authoritative database transfer failures to safe typed client-error details. */
export function ownershipTransferErrorShape(err: unknown): TransferErrorShape | null {
  const marker = ownershipTransferMarker(err);
  if (!marker) return null;
  const shape = TRANSFER_ERROR_STATUSES[marker];
  if (!shape) return null;
  return { status: shape[0], message: shape[1], code: marker };
}
