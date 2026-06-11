/**
 * Shared analytics data hook (WP-10).
 *
 * Powers BOTH analytics placements from one code path so they behave like a
 * single system rather than two:
 *   - top-level `/analytics`  → `useAnalytics({})`            (all widgets)
 *   - widget Analytics tab    → `useAnalytics({ widgetId })`  (one widget)
 *
 * It loads the relevant widgets + their `usage_events` and folds them into the
 * pure {@link computeAnalyticsSummary} aggregation. The summary is
 * informational only and is never used for billing (Stripe is the source of
 * truth).
 */
import { useCallback, useEffect, useState } from 'react';
import { getWidget, listWidgets } from '../widgets/widgetsApi.js';
import { listUsage } from './analyticsApi.js';
import {
  computeAnalyticsSummary,
  type AnalyticsSummary,
  type WidgetRef,
} from './metrics.js';

/** Options selecting the analytics scope. */
export interface UseAnalyticsOptions {
  /** When set, scope to a single widget (the widget-detail Analytics tab). */
  readonly widgetId?: string;
}

export interface AnalyticsState {
  readonly summary: AnalyticsSummary | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly reload: () => void;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/**
 * Loads and aggregates analytics for the requested scope.
 *
 * @param options - Pass `{ widgetId }` to scope to a single widget; `{}` for
 *   the account-wide view across every widget the user can see.
 * @returns Loading/error/summary state plus a `reload` helper.
 */
export function useAnalytics(options: UseAnalyticsOptions = {}): AnalyticsState {
  const { widgetId } = options;
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);

    // Resolve the widget set being measured: one widget for the tab, all
    // visible widgets for the top-level page.
    const widgetsPromise: Promise<WidgetRef[]> = widgetId
      ? getWidget(widgetId).then((widget) => (widget ? [{ id: widget.id, name: widget.name }] : []))
      : listWidgets().then((widgets) => widgets.map((w) => ({ id: w.id, name: w.name })));

    Promise.all([widgetsPromise, listUsage(widgetId ? { widgetId } : {})])
      .then(([widgets, events]) => {
        setSummary(computeAnalyticsSummary(events, widgets, new Date()));
      })
      .catch((e: unknown) => setError(messageOf(e, 'Failed to load analytics')))
      .finally(() => setLoading(false));
  }, [widgetId]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { summary, loading, error, reload };
}
