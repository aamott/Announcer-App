/**
 * Scheduling-window validation for announcement mutations.
 *
 * Rule (locked in `plan:announcement-scheduling`): when both `startsAt` and
 * `endsAt` are set, `endsAt` must be strictly after `startsAt`; either bound
 * may be null independently (null start = started, null end = no automatic
 * end). The serving window is half-open [startsAt, endsAt).
 *
 * Write-path note: announcement CRUD is currently a deliberate direct
 * browser/PostgREST write (RLS + column privileges are the authorization
 * layer), so the authoritative enforcement of this invariant on that path is
 * the `announcements_window_check` database constraint (migration 0010). This
 * module is the API worker's mirror of the same rule for API-mediated
 * announcement mutations, keeping the worker's validation contract tested and
 * ready rather than duplicating the comparison ad hoc per endpoint.
 *
 * Pure and dependency-free so it is unit-testable without a store or clock.
 */

/** Result of validating a scheduling window pair. */
export type SchedulingWindowValidation =
  | { readonly ok: true }
  | { readonly ok: false; readonly message: string };

/**
 * Parses an ISO-8601 timestamp into epoch milliseconds, or `null` when the
 * value is absent (unbounded). Invalid date strings yield `NaN`.
 */
function toEpochMs(iso: string | null | undefined): number | null {
  if (iso === null || iso === undefined) return null;
  return Date.parse(iso);
}

/**
 * Validates a scheduling window pair.
 *
 * @param startsAt - ISO-8601 window start, or null/undefined for "started".
 * @param endsAt - ISO-8601 window end, or null/undefined for "no automatic end".
 * @returns `{ ok: true }` when the window is valid; otherwise a rejection
 *   message. Inverted (`endsAt <= startsAt`) and unparseable timestamps are
 *   rejected; either bound may independently be null.
 */
export function validateSchedulingWindow(
  startsAt: string | null | undefined,
  endsAt: string | null | undefined,
): SchedulingWindowValidation {
  const start = toEpochMs(startsAt);
  const end = toEpochMs(endsAt);

  if (start !== null && Number.isNaN(start)) {
    return { ok: false, message: 'startsAt must be a valid ISO-8601 timestamp.' };
  }
  if (end !== null && Number.isNaN(end)) {
    return { ok: false, message: 'endsAt must be a valid ISO-8601 timestamp.' };
  }
  // Half-open [start, end): a zero-length or inverted window can never be
  // live, so equality is rejected alongside inversion.
  if (start !== null && end !== null && end <= start) {
    return { ok: false, message: 'endsAt must be after startsAt.' };
  }
  return { ok: true };
}

/**
 * Throws a `SchedulingWindowError` (HTTP 400) when the window is invalid.
 * Mirrors the fail-loudly typed-error style of the lifecycle handler.
 *
 * @throws {SchedulingWindowError} When the window pair is invalid.
 */
export function assertValidSchedulingWindow(
  startsAt: string | null | undefined,
  endsAt: string | null | undefined,
): void {
  const result = validateSchedulingWindow(startsAt, endsAt);
  if (!result.ok) {
    throw new SchedulingWindowError(result.message);
  }
}

/** Validation failure carrying the HTTP status the worker returns. */
export class SchedulingWindowError extends Error {
  readonly status = 400;

  constructor(message: string) {
    super(message);
    this.name = 'SchedulingWindowError';
  }
}
