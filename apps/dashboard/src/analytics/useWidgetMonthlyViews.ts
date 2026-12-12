/**
 * Single-widget monthly views counter for the widget-page status line.
 *
 * A slim counterpart to `useAnalytics`: where that hook builds the full
 * dashboard aggregation, this answers exactly one question — "how many views
 * this calendar month" — for the plain-language status sentence. Like the
 * widgets-table rollup it is best-effort display data: failures degrade to
 * `null` (the sentence simply omits the segment) rather than erroring the page.
 * Month boundaries are UTC, matching `usage_events` storage. Informational
 * only — never billing-relevant (Stripe is the billing source of truth).
 */
import { useCallback, useEffect, useState } from 'react';
import { listUsage } from './analyticsApi.js';
import { startOfMonthUtc } from './metrics.js';

type MonthlyViewsStatus = 'loading' | 'ready' | 'error';

export interface WidgetMonthlyViewsState {
  /** Views this calendar month; null unless successfully loaded. */
  readonly views: number | null;
  readonly status: MonthlyViewsStatus;
  readonly reload: () => void;
}

/**
 * Loads the current-month view count for one widget.
 *
 * @param widgetId - The widget to count views for.
 * @param enabled - Pass false to skip the round-trip (e.g. when the widget
 *   itself failed to load); state resets to a null/loading baseline.
 */
export function useWidgetMonthlyViews(widgetId: string, enabled: boolean): WidgetMonthlyViewsState {
  const [state, setState] = useState<{ views: number | null; status: MonthlyViewsStatus }>({
    views: null,
    status: 'loading',
  });

  const reload = useCallback(() => {
    if (!enabled) {
      setState({ views: null, status: 'loading' });
      return;
    }
    let cancelled = false;
    setState({ views: null, status: 'loading' });
    // Defer into the promise chain so a synchronous "not configured" throw from
    // the data layer becomes the degraded state instead of crashing the render.
    Promise.resolve()
      .then(() => listUsage({ widgetId, sinceDay: startOfMonthUtc(new Date()).slice(0, 10) }))
      .then((events) => {
        if (cancelled) return;
        setState({
          views: events.reduce((total, event) => total + event.views, 0),
          status: 'ready',
        });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // Fail loud in logs, degrade quietly in the UI: the status line drops
        // the views segment while the rest of the page is fully functional.
        console.error('Widget monthly views failed; status line omits the segment', error);
        setState({ views: null, status: 'error' });
      });
    // The cancellation flag is local to this invocation; the effect cleanup
    // below handles unmounting by ignoring late resolutions.
    return () => {
      cancelled = true;
    };
  }, [widgetId, enabled]);

  useEffect(() => {
    const cancel = reload();
    return cancel;
  }, [reload]);

  return { views: state.views, status: state.status, reload };
}
