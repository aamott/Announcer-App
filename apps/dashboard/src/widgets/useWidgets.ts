/** React hooks for loading widgets in the dashboard (WP-07). */
import { useCallback, useEffect, useState } from 'react';
import type { Widget } from '@announceit/types';
import { getWidget, listWidgets } from './widgetsApi.js';

export interface WidgetsListState {
  readonly widgets: Widget[];
  readonly loading: boolean;
  readonly error: string | null;
  readonly reload: () => void;
}

function messageOf(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback;
}

/** Loads the widgets visible to the current user and exposes a reload helper. */
export function useWidgets(): WidgetsListState {
  const [widgets, setWidgets] = useState<Widget[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    // Defer into the promise chain so a synchronous "not configured" throw from
    // the data layer becomes an error state instead of crashing the render.
    Promise.resolve()
      .then(() => listWidgets())
      .then(setWidgets)
      .catch((e: unknown) => setError(messageOf(e, 'Failed to load widgets')))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { widgets, loading, error, reload };
}

export interface WidgetState {
  readonly widget: Widget | null;
  readonly loading: boolean;
  readonly error: string | null;
  /** User-visible reload: shows the loading state and is used for explicit retries. */
  readonly reload: () => void;
  /** Silent background refresh that preserves the currently rendered widget chrome. */
  readonly refresh: () => Promise<void>;
  /** Replaces the loaded widget after a successful mutation (e.g. rename). */
  readonly setWidget: (widget: Widget) => void;
}

/** Loads a single widget by id for the widget-detail routes. */
export function useWidget(widgetId: string): WidgetState {
  const [widget, setWidget] = useState<Widget | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    (silent: boolean) => {
      if (!silent) {
        setLoading(true);
        // A route-param change reuses this hook instance. Never let the prior
        // widget survive a failed/missing load for the new id — that would
        // render the wrong widget under the new URL.
        setWidget(null);
      }
      setError(null);
      // Defer into the promise chain so a synchronous "not configured" throw from
      // the data layer becomes an error state instead of crashing the render.
      return Promise.resolve()
        .then(() => getWidget(widgetId))
        .then(setWidget)
        .catch((e: unknown) => {
          // Background verification refreshes are best-effort: keep the current
          // setup surface intact across a transient network failure instead of
          // replacing it with a destructive error state. Explicit reloads still
          // surface the error normally.
          if (silent) {
            console.warn('Silent widget refresh failed.', e);
          } else {
            setError(messageOf(e, 'Failed to load widget'));
          }
        })
        .finally(() => {
          if (!silent) setLoading(false);
        });
    },
    [widgetId],
  );

  const reload = useCallback(() => {
    void load(false);
  }, [load]);
  const refresh = useCallback(() => load(true), [load]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { widget, loading, error, reload, refresh, setWidget };
}
