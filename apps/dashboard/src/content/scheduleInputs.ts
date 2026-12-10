/**
 * Conversion helpers between ISO-8601 scheduling timestamps (`startsAt` /
 * `endsAt`, UTC) and the `<input type="datetime-local">` / `<input type="date">`
 * string values the announcement editor edits. Pure and clock-free so boundary
 * behavior is unit-testable.
 *
 * Semantics (locked with the widget-page editor design):
 *
 * - `startsAt` is edited with a datetime-local input in the VIEWER'S local
 *   timezone — a shop owner scheduling "Friday at 8:00 AM" means their wall
 *   clock, matching the list copy "Goes live Friday at 8:00 AM".
 * - `endsAt` is edited with a date input and means "shows through the end of
 *   that local date". Because the serving window's upper bound is EXCLUSIVE
 *   (see `apps/widget-runtime/src/scheduling.ts`), the stored instant is the
 *   start of the FOLLOWING local day: picking "Dec 24" keeps the announcement
 *   up for all of Dec 24 and takes it down as Dec 25 begins.
 */

/** Pads a number to two digits for input value formatting. */
function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** True when the datetime-local/date input value parses to a real instant. */
function parseLocalNaive(value: string): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);

  // Construct in local time and validate the fields after normalization.
  // This rejects both impossible dates/times and wall times skipped by a DST
  // transition instead of silently shifting them to another local time.
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(hour, minute, 0, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== hour ||
    date.getMinutes() !== minute
  ) {
    return null;
  }
  return date;
}

/**
 * Formats an ISO instant as a `datetime-local` input value (`YYYY-MM-DDTHH:mm`)
 * in the viewer's local timezone. Returns '' for null/invalid input.
 *
 * @param iso - ISO-8601 timestamp, or null.
 */
export function isoToLocalDateTimeInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return (
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  );
}

/**
 * Parses a `datetime-local` input value (local wall time) into an ISO instant.
 * Returns null for empty/invalid values.
 *
 * @param value - The raw input value (`YYYY-MM-DDTHH:mm`).
 */
export function localDateTimeInputToIso(value: string): string | null {
  const date = parseLocalNaive(value);
  return date ? date.toISOString() : null;
}

/**
 * Formats an ISO instant as a `date` input value (`YYYY-MM-DD`) in the viewer's
 * local timezone. Note the input represents the wall-date the instant falls on;
 * for `endsAt` (start-of-next-day, exclusive) this round-trips to the correct
 * last-shown date because the stored instant is already the following midnight.
 * Returns '' for null/invalid input.
 *
 * @param iso - ISO-8601 timestamp, or null.
 */
export function isoToDateInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  // endsAt is stored as the EXCLUSIVE start of the day after the last shown
  // date. When the instant is exactly local midnight, the date the user picked
  // is the previous day — subtract one minute so the round-trip is stable.
  const shifted = new Date(date.getTime() - 60_000);
  return `${shifted.getFullYear()}-${pad2(shifted.getMonth() + 1)}-${pad2(shifted.getDate())}`;
}

/**
 * Parses a `date` input value into the exclusive `endsAt` instant: the start
 * of the day AFTER the picked local date (so the announcement shows through
 * the picked date). Returns null for empty/invalid values.
 *
 * @param value - The raw input value (`YYYY-MM-DD`).
 */
export function dateInputToEndOfDayIso(value: string): string | null {
  if (!value) return null;
  // Parse the calendar date manually and use the local Date constructor so DST
  // transitions resolve correctly (adding 24h across spring-forward would land
  // at 1am rather than local midnight).
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // Use setFullYear to preserve years 0000–0099 (the multi-argument Date
  // constructor remaps those years into 1900–1999). Check the normalized
  // calendar fields so impossible dates like February 31 are rejected.
  const calendarDate = new Date(0);
  calendarDate.setFullYear(year, month - 1, day);
  calendarDate.setHours(0, 0, 0, 0);
  if (
    calendarDate.getFullYear() !== year ||
    calendarDate.getMonth() !== month - 1 ||
    calendarDate.getDate() !== day
  ) {
    return null;
  }

  // Advance by one local calendar day so DST transitions don't turn the
  // exclusive midnight into 1am or 11pm.
  const startOfNextDay = new Date(calendarDate);
  startOfNextDay.setDate(calendarDate.getDate() + 1);
  if (Number.isNaN(startOfNextDay.getTime())) return null;
  return startOfNextDay.toISOString();
}
