/**
 * Scheduling-window serving predicate for the widget runtime.
 *
 * An announcement is servable when `published` (enforced in the PostgREST
 * query) AND now is within the half-open window [startsAt, endsAt):
 *   - null/undefined start = already started (inclusive lower bound)
 *   - null/undefined end   = no automatic end (exclusive upper bound)
 *
 * Rows served before migration 0010 (or through the pre-migration fallback
 * projection) carry no window fields at all; `undefined` is therefore treated
 * exactly like `null` so legacy rows keep their published-only behavior.
 *
 * This is a pure time comparison — no I/O, no throwing, no new failure modes
 * on the serving path. Unparseable timestamps fail CLOSED (treated as
 * unservable): a corrupt window must never extend serving beyond its bounds,
 * and the database constraint makes such rows unreachable in practice.
 */

/**
 * Returns true when `now` is inside the half-open scheduling window.
 *
 * @param startsAt - ISO-8601 window start, or null/undefined for "started".
 * @param endsAt - ISO-8601 window end, or null/undefined for "no end".
 * @param now - The serving instant (epoch ms).
 */
export function isWithinScheduleWindow(
  startsAt: string | null | undefined,
  endsAt: string | null | undefined,
  now: number,
): boolean {
  if (startsAt != null) {
    const start = Date.parse(startsAt);
    // Inclusive lower bound: exactly at the start instant the item is live.
    if (Number.isNaN(start) || now < start) return false;
  }
  if (endsAt != null) {
    const end = Date.parse(endsAt);
    // Exclusive upper bound: exactly at the end instant the item has ended.
    if (Number.isNaN(end) || now >= end) return false;
  }
  return true;
}
