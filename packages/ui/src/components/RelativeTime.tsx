import type { HTMLAttributes } from 'react';

export interface RelativeTimeProps extends Omit<HTMLAttributes<HTMLTimeElement>, 'children'> {
  /** The moment to describe. Accepts a Date, epoch milliseconds, or an ISO string. */
  readonly date: Date | string | number;
  /**
   * Reference "now". Defaults to the current time at render. Injectable for
   * tests and for server/consistent rendering.
   */
  readonly now?: Date | number;
  /** BCP-47 locale for both formats. Defaults to the runtime locale. */
  readonly locale?: string;
}

const UNITS: ReadonlyArray<{ unit: Intl.RelativeTimeFormatUnit; seconds: number }> = [
  { unit: 'year', seconds: 31_557_600 }, // 365.25 days
  { unit: 'month', seconds: 2_629_800 }, // year / 12
  { unit: 'week', seconds: 604_800 },
  { unit: 'day', seconds: 86_400 },
  { unit: 'hour', seconds: 3_600 },
  { unit: 'minute', seconds: 60 },
  { unit: 'second', seconds: 1 },
];

/**
 * Relative timestamp ("2h ago", "in 3 days") rendered in a semantic `<time>`
 * element. The absolute time is always available: machine-readable in
 * `datetime` and human-readable in `title` (hover/focus tooltip).
 *
 * Uses `Intl.RelativeTimeFormat` with `numeric: 'auto'` for natural phrasing
 * ("yesterday", "now"). The largest unit whose absolute value is at least one
 * is used, so precision coarsens with distance — the text is computed at
 * render time and does not tick live; re-render (e.g. on navigation or data
 * refetch) to refresh.
 *
 * Invalid dates render nothing — better a missing timestamp than "NaN years ago".
 */
export function RelativeTime({ date, now, locale, ...rest }: RelativeTimeProps) {
  const dateMs = date instanceof Date ? date.getTime() : new Date(date).getTime();
  if (Number.isNaN(dateMs)) {
    return null;
  }
  let nowMs: number;
  if (now === undefined) {
    nowMs = Date.now();
  } else if (now instanceof Date) {
    nowMs = now.getTime();
  } else {
    nowMs = now;
  }

  const diffSeconds = (dateMs - nowMs) / 1000;
  const absSeconds = Math.abs(diffSeconds);

  const { unit, seconds } = UNITS.find(({ seconds: unitSeconds }) => absSeconds >= unitSeconds) ??
    UNITS[UNITS.length - 1] ?? { unit: 'second' as const, seconds: 1 };

  const relativeFormat = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const relative = relativeFormat.format(Math.round(diffSeconds / seconds), unit);

  const absolute = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(dateMs);

  return (
    <time {...rest} dateTime={new Date(dateMs).toISOString()} title={absolute}>
      {relative}
    </time>
  );
}
