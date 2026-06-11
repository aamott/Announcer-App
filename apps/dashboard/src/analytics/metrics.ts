/**
 * Pure aggregation + formatting for the Phase 1 analytics metrics (WP-10).
 *
 * Phase 1 metrics (per `plan docs/PHASE_1_UI_PLAN.md` "Phase 1 Analytics UI"):
 *   - Total views (all time)
 *   - Monthly views (current calendar month)
 *   - Per-widget views (a breakdown by widget)
 *
 * These are derived from `usage_events` for INFORMATIONAL display only. They are
 * **not** the billing source of truth — Stripe is. Nothing here should ever be
 * used to compute billable usage.
 *
 * The functions are pure (no I/O, no `Date.now()` reads — `now` is injected) so
 * they are deterministic and unit-testable. The same computed summary feeds both
 * the top-level `/analytics` page and the widget-detail Analytics tab.
 */
import type { UsageView } from '@announceit/api-client';

/** A minimal widget reference used to label per-widget rows. */
export interface WidgetRef {
  readonly id: string;
  readonly name: string;
}

/** View total attributed to a single widget. */
export interface WidgetViews {
  readonly widgetId: string;
  readonly widgetName: string;
  readonly views: number;
}

/** Computed, ready-to-render analytics summary shared by both placements. */
export interface AnalyticsSummary {
  /** Total views across all included events (all time). */
  readonly totalViews: number;
  /** Views recorded in the current calendar month (UTC). */
  readonly monthlyViews: number;
  /** Per-widget breakdown, highest views first. Includes zero-view widgets. */
  readonly perWidget: readonly WidgetViews[];
  /** Whether any usage has been recorded; drives the "no data yet" empty state. */
  readonly hasData: boolean;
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

/**
 * Aggregates raw usage events into the Phase 1 analytics summary.
 *
 * @param events - Usage views the user is permitted to see (RLS-scoped upstream).
 * @param widgets - Widgets to label/aggregate by. Widgets with no events appear
 *   with a zero count so the breakdown reflects the full account (or the single
 *   widget on the detail tab).
 * @param now - Reference instant used to bound the "monthly" window.
 * @returns A fully computed {@link AnalyticsSummary}.
 */
export function computeAnalyticsSummary(
  events: readonly UsageView[],
  widgets: readonly WidgetRef[],
  now: Date,
): AnalyticsSummary {
  const monthStart = startOfMonthUtc(now);

  // Sum views per widget id in a single pass.
  const viewsByWidget = new Map<string, number>();
  let totalViews = 0;
  let monthlyViews = 0;

  for (const event of events) {
    totalViews += event.views;
    if (event.occurredAt >= monthStart) {
      monthlyViews += event.views;
    }
    viewsByWidget.set(event.widgetId, (viewsByWidget.get(event.widgetId) ?? 0) + event.views);
  }

  // Build the per-widget breakdown from the known widgets so names are stable
  // and zero-view widgets are still represented.
  const perWidget: WidgetViews[] = widgets.map((widget) => ({
    widgetId: widget.id,
    widgetName: widget.name,
    views: viewsByWidget.get(widget.id) ?? 0,
  }));

  // Highest views first; ties broken by name for a stable, readable order.
  perWidget.sort((a, b) => b.views - a.views || a.widgetName.localeCompare(b.widgetName));

  return {
    totalViews,
    monthlyViews,
    perWidget,
    hasData: events.length > 0,
  };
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
