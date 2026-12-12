/**
 * Second-pass monthly views rollup for the widgets list (`plan:widgets-table`).
 *
 * The base table renders immediately from the widget rows; this hook loads the
 * current-calendar-month daily usage totals afterwards and the Views column
 * fills in when it lands. The rollup is best-effort display data: while loading
 * — or if the aggregation fails — consumers get `null` and render `–`. The
 * failure is logged, never thrown into the user's face, because the base list
 * is intact (display degradation, not error swallowing).
 *
 * The data is informational only and never billing-relevant: Stripe is the
 * billing source of truth. Month boundaries are UTC, matching `usage_events`
 * storage and the analytics page aggregation.
 */
import { useEffect, useState } from 'react';
import type { UsageView } from '@announceit/api-client';
import { listUsage } from '../analytics/analyticsApi.js';
import { startOfMonthUtc } from '../analytics/metrics.js';

type WidgetViewsStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface WidgetViewsState {
  /** Per-widget views for the current calendar month; `null` unless `ready`. */
  readonly viewsByWidgetId: ReadonlyMap<string, number> | null;
  readonly status: WidgetViewsStatus;
}

/** Sums daily views per widget id. Exported for unit tests. */
export function aggregateViewsByWidget(events: readonly UsageView[]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const event of events) {
    totals.set(event.widgetId, (totals.get(event.widgetId) ?? 0) + event.views);
  }
  return totals;
}

/**
 * Loads the current-month per-widget views rollup as a second pass. The map is
 * keyed by widget id, so list mutations (clone/archive/delete) never invalidate
 * it — counts that no longer have a row are simply unreferenced.
 *
 * @param enabled - Pass false while the base list is empty/errored to skip the
 *   aggregation round-trip entirely.
 */
export function useWidgetViews(enabled: boolean): WidgetViewsState {
  const [state, setState] = useState<WidgetViewsState>({ viewsByWidgetId: null, status: 'idle' });

  useEffect(() => {
    if (!enabled) {
      setState({ viewsByWidgetId: null, status: 'idle' });
      return;
    }
    let current = true;
    setState({ viewsByWidgetId: null, status: 'loading' });

    // Defer into the promise chain so a synchronous "not configured" throw from
    // the data layer becomes the degraded error state instead of crashing React.
    Promise.resolve()
      .then(() => listUsage({ sinceDay: startOfMonthUtc(new Date()).slice(0, 10) }))
      .then((events) => {
        if (!current) return;
        setState({ viewsByWidgetId: aggregateViewsByWidget(events), status: 'ready' });
      })
      .catch((error: unknown) => {
        if (!current) return;
        // Fail loud in logs, degrade quietly in the UI: the Views column shows
        // `–` while the rest of the table is fully functional.
        console.error('Widgets views rollup failed; cells degrade to –', error);
        setState({ viewsByWidgetId: null, status: 'error' });
      });

    return () => {
      current = false;
    };
  }, [enabled]);

  return state;
}
