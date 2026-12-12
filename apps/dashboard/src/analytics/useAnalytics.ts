/**
 * Account analytics data hook.
 *
 * Loads visible widgets and their UTC daily usage totals in parallel.
 * `computeRangeReport` reuses those totals when the selected range changes.
 *
 * The data is informational only and is never used for billing (Stripe is the
 * source of truth).
 */
import { useCallback, useEffect, useState } from 'react';
import type { UsageView } from '@announceit/api-client';
import { listWidgets } from '../widgets/widgetsApi.js';
import { listUsage } from './analyticsApi.js';
import type { WidgetRef } from './metrics.js';

export interface AnalyticsState {
  readonly events: readonly UsageView[];
  readonly widgets: readonly WidgetRef[];
  readonly loading: boolean;
  readonly error: string | null;
  readonly reload: () => void;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/**
 * Loads account-wide analytics inputs: every widget the user can see plus all
 * daily usage totals visible to them.
 *
 * @returns Loading/error state plus daily usage totals, widget refs, and a `reload`.
 */
export function useAnalytics(): AnalyticsState {
  const [events, setEvents] = useState<readonly UsageView[]>([]);
  const [widgets, setWidgets] = useState<readonly WidgetRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);

    Promise.all([listWidgets(), listUsage()])
      .then(([widgetRows, usageEvents]) => {
        setWidgets(widgetRows.map((widget) => ({ id: widget.id, name: widget.name })));
        setEvents(usageEvents);
      })
      .catch((e: unknown) => setError(messageOf(e, 'Failed to load analytics')))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { events, widgets, loading, error, reload };
}
