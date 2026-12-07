/**
 * Pure aggregation + formatting for the analytics report (WP-10, reworked for
 * plan:billing-analytics-account-refresh).
 *
 * The report is derived from `usage_events` for INFORMATIONAL display only. It
 * is **not** the billing source of truth — Stripe is. Nothing here should ever
 * be used to compute billable usage.
 *
 * Ranges are fixed (`7d` / `30d` / `month` / `all`) — there is deliberately no
 * custom date-range picker. Days are UTC because `usage_events.occurred_at` is
 * stored/compared in UTC; this keeps "monthly" semantics aligned with the
 * existing month rollup.
 *
 * The functions are pure (no I/O, no `Date.now()` reads — `now` is injected)
 * so they are deterministic and unit-testable.
 */
import type { UsageView } from '@announceit/api-client';

/** A minimal widget reference used to label per-widget rows. */
export interface WidgetRef {
  readonly id: string;
  readonly name: string;
}

/** Fixed analytics ranges. `month` is the current UTC calendar month to date. */
export const ANALYTICS_RANGES = ['7d', '30d', 'month', 'all'] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

export const DEFAULT_ANALYTICS_RANGE: AnalyticsRange = '30d';

/**
 * Parses a URL query value into a range, falling back to the default.
 *
 * @param param - The raw `?range=` value (possibly null/unknown).
 * @returns A valid {@link AnalyticsRange}.
 */
export function parseAnalyticsRange(param: string | null): AnalyticsRange {
  return (ANALYTICS_RANGES as readonly string[]).includes(param ?? '')
    ? (param as AnalyticsRange)
    : DEFAULT_ANALYTICS_RANGE;
}

/** Human-facing range phrasing used in headings and column labels. */
export function rangeLabel(range: AnalyticsRange): string {
  switch (range) {
    case '7d':
      return 'last 7 days';
    case '30d':
      return 'last 30 days';
    case 'month':
      return 'month to date';
    case 'all':
      return 'all time';
  }
}

/** Short column-heading phrasing for the active range. */
export function rangeColumnLabel(range: AnalyticsRange): string {
  switch (range) {
    case '7d':
      return 'Last 7d';
    case '30d':
      return 'Last 30d';
    case 'month':
      return 'This month';
    case 'all':
      return 'All time';
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Returns the UTC midnight instant of the day containing `date`. */
export function startOfDayUtc(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/**
 * Returns the ISO-8601 timestamp for the start of `now`'s calendar month in UTC.
 *
 * Using UTC keeps "monthly views" deterministic and aligned with how
 * `usage_events.occurred_at` is stored (timestamptz, compared in UTC).
 *
 * @param now - The reference instant.
 * @returns ISO-8601 string at the first millisecond of the UTC month.
 */
export function startOfMonthUtc(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

/** YYYY-MM-DD (UTC) key for bucketing. */
function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Short human label for a YYYY-MM-DD UTC day key, e.g. "Dec 17". */
export function formatDayLabel(key: string): string {
  const [year, month, day] = key.split('-').map((part) => Number(part));
  const date = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** One exact day of views inside the active range. */
export interface DailyViews {
  /** YYYY-MM-DD (UTC). */
  readonly key: string;
  readonly views: number;
}

/** Per-widget range row. Zero-view widgets are included deliberately. */
export interface WidgetRangeViews {
  readonly widgetId: string;
  readonly widgetName: string;
  /** Views inside the active range. */
  readonly rangeViews: number;
  /** Lifetime views for the widget. */
  readonly allTimeViews: number;
  /** Fraction (0–1) of total range views attributable to this widget. */
  readonly share: number;
}

/** Peak day inside the range; null when the range has no views at all. */
export interface PeakDay {
  readonly key: string;
  readonly views: number;
}

/** Fully computed analytics report for one fixed range. */
export interface AnalyticsReport {
  readonly range: AnalyticsRange;
  /** Number of UTC days the range covers (>= 1). */
  readonly dayCount: number;
  /** First/last day keys of the range, for axis endpoint labels. */
  readonly firstDayKey: string;
  readonly lastDayKey: string;
  /** Exact daily totals across the range — every day, including zero-view days. */
  readonly daily: readonly DailyViews[];
  readonly totalViews: number;
  /** Whole-number average views per day across the range. */
  readonly averagePerDay: number;
  readonly peakDay: PeakDay | null;
  /** Lifetime views across every widget in scope, independent of the range. */
  readonly allTimeViews: number;
  readonly perWidget: readonly WidgetRangeViews[];
  /** Whether any usage has ever been recorded in scope. */
  readonly hasAnyData: boolean;
}

/**
 * Resolves the [firstDay, lastDay] UTC day span for a range.
 *
 * `all` spans from the first event's day through today; with no events it
 * collapses to today only (an empty but well-defined span).
 */
function rangeSpan(
  range: AnalyticsRange,
  now: Date,
  events: readonly UsageView[],
): { firstDay: Date; lastDay: Date } {
  const today = startOfDayUtc(now);
  switch (range) {
    case '7d':
      return { firstDay: new Date(today.getTime() - 6 * DAY_MS), lastDay: today };
    case '30d':
      return { firstDay: new Date(today.getTime() - 29 * DAY_MS), lastDay: today };
    case 'month':
      return {
        firstDay: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
        lastDay: today,
      };
    case 'all': {
      let earliest: Date | null = null;
      for (const event of events) {
        const day = startOfDayUtc(new Date(event.occurredAt));
        if (earliest === null || day.getTime() < earliest.getTime()) earliest = day;
      }
      return { firstDay: earliest ?? today, lastDay: today };
    }
  }
}

/**
 * Aggregates raw usage events into a fixed-range analytics report.
 *
 * Daily totals are exact (no fake precision): every UTC day in the range is
 * represented, including zero-view days, so time position stays meaningful.
 * Per-widget rows include zero-view widgets — useful activation feedback.
 *
 * @param events - Usage views the user is permitted to see (RLS-scoped upstream).
 * @param widgets - Widgets to label/aggregate by.
 * @param now - Reference instant bounding the range.
 * @param range - The fixed range to report on.
 * @returns A fully computed {@link AnalyticsReport}.
 */
export function computeRangeReport(
  events: readonly UsageView[],
  widgets: readonly WidgetRef[],
  now: Date,
  range: AnalyticsRange,
): AnalyticsReport {
  const { firstDay, lastDay } = rangeSpan(range, now, events);
  const firstKey = dayKey(firstDay);
  const lastKey = dayKey(lastDay);
  const dayCount = Math.round((lastDay.getTime() - firstDay.getTime()) / DAY_MS) + 1;

  // Exact per-day + per-widget sums in a single pass.
  const viewsByDay = new Map<string, number>();
  const rangeViewsByWidget = new Map<string, number>();
  const allTimeViewsByWidget = new Map<string, number>();
  let totalViews = 0;
  let allTimeViews = 0;

  for (const event of events) {
    allTimeViews += event.views;
    allTimeViewsByWidget.set(
      event.widgetId,
      (allTimeViewsByWidget.get(event.widgetId) ?? 0) + event.views,
    );
    const key = dayKey(new Date(event.occurredAt));
    if (key >= firstKey && key <= lastKey) {
      totalViews += event.views;
      viewsByDay.set(key, (viewsByDay.get(key) ?? 0) + event.views);
      rangeViewsByWidget.set(
        event.widgetId,
        (rangeViewsByWidget.get(event.widgetId) ?? 0) + event.views,
      );
    }
  }

  // Every day in the range, including zero-view days.
  const daily: DailyViews[] = [];
  let peakDay: PeakDay | null = null;
  for (let index = 0; index < dayCount; index += 1) {
    const key = dayKey(new Date(firstDay.getTime() + index * DAY_MS));
    const views = viewsByDay.get(key) ?? 0;
    daily.push({ key, views });
    if (views > 0 && (peakDay === null || views > peakDay.views)) {
      peakDay = { key, views };
    }
  }

  const perWidget: WidgetRangeViews[] = widgets.map((widget) => {
    const rangeViews = rangeViewsByWidget.get(widget.id) ?? 0;
    return {
      widgetId: widget.id,
      widgetName: widget.name,
      rangeViews,
      allTimeViews: allTimeViewsByWidget.get(widget.id) ?? 0,
      share: totalViews > 0 ? rangeViews / totalViews : 0,
    };
  });
  // Highest range views first; ties broken by name for a stable, readable order.
  perWidget.sort((a, b) => b.rangeViews - a.rangeViews || a.widgetName.localeCompare(b.widgetName));

  return {
    range,
    dayCount,
    firstDayKey: firstKey,
    lastDayKey: lastKey,
    daily,
    totalViews,
    averagePerDay: Math.round(totalViews / dayCount),
    peakDay,
    allTimeViews,
    perWidget,
    hasAnyData: events.length > 0,
  };
}

/** One presentation bin of the bar visualization: an exact multi-day sum. */
export interface ViewsBin {
  /** First/last day keys covered by the bin (identical for single-day bins). */
  readonly firstKey: string;
  readonly lastKey: string;
  readonly views: number;
  readonly dayCount: number;
}

/**
 * Groups exact daily totals into at most `maxBars` honest bins.
 *
 * Binning is pure aggregation — multi-day bins sum whole days, never fractions
 * or interpolations — so grouped bars stay truthful at every viewport width.
 * Zero-view days remain visible as zero-height slots inside their bin.
 *
 * @param daily - Exact daily totals from {@link computeRangeReport}.
 * @param maxBars - Presentation budget (e.g. 30 desktop / 15 tablet / 10 phone).
 * @returns Bins in chronological order.
 */
export function binDaily(daily: readonly DailyViews[], maxBars: number): readonly ViewsBin[] {
  if (daily.length === 0) return [];
  const binDays = Math.max(1, Math.ceil(daily.length / Math.max(1, maxBars)));
  const bins: ViewsBin[] = [];
  for (let start = 0; start < daily.length; start += binDays) {
    const slice = daily.slice(start, start + binDays);
    const first = slice[0];
    const last = slice[slice.length - 1];
    if (!first || !last) continue;
    bins.push({
      firstKey: first.key,
      lastKey: last.key,
      views: slice.reduce((sum, day) => sum + day.views, 0),
      dayCount: slice.length,
    });
  }
  return bins;
}

/**
 * Formats a view count for display with locale grouping (e.g. `1,234`).
 *
 * @param views - A non-negative view count.
 * @returns The grouped string representation.
 */
export function formatViews(views: number): string {
  return views.toLocaleString('en-US');
}
