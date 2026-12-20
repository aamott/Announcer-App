/**
 * URL-synced list state for the widgets page (`plan:widgets-table`).
 *
 * The query (`q`, `status`, `embed`, `ownership`, `sort`, `dir`, `page`) lives in the URL
 * so views are shareable and browser back/forward reconstructs them; defaults
 * are omitted to keep links clean. This hook owns the whole pipeline —
 * row model → filter → sort (with setup-incomplete pinning) → paginate — so
 * the table and the mobile cards always render the same rows.
 */
import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Widget } from '@announceit/types';
import {
  buildWidgetRows,
  DEFAULT_WIDGET_LIST_QUERY,
  filterWidgetRows,
  paginateWidgetRows,
  parseWidgetListQuery,
  sortWidgetRows,
  writeWidgetListQuery,
  type WidgetListQuery,
  type WidgetPage,
  type WidgetRow,
} from './widgetListModel.js';

export interface WidgetListState {
  /** The normalized query as parsed from the URL. */
  readonly query: WidgetListQuery;
  /**
   * Merges a patch into the query. Any change other than pagination itself
   * resets to page 1 — keeping a stale page would strand the user on an empty
   * slice after narrowing the result set.
   */
  readonly updateQuery: (patch: Partial<WidgetListQuery>) => void;
  /** Clears search + filters + sort back to the default view. */
  readonly clearAll: () => void;
  /** Rows after filtering+sorting, before pagination (for accurate counts). */
  readonly filteredRows: readonly WidgetRow[];
  /** The current page slice plus pagination metadata. */
  readonly pageSlice: WidgetPage;
  /** True when search or any filter is narrowing the base list. */
  readonly hasActiveFilters: boolean;
}

export function useWidgetListState(
  widgets: readonly Widget[],
  viewsByWidgetId: ReadonlyMap<string, number> | null,
  currentUserId: string,
): WidgetListState {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = useMemo(() => parseWidgetListQuery(searchParams), [searchParams]);

  const updateQuery = useCallback(
    (patch: Partial<WidgetListQuery>) => {
      setSearchParams((prev) => {
        const current = parseWidgetListQuery(prev);
        const merged = { ...current, ...patch };
        const resetsPage = Object.keys(patch).some((key) => key !== 'page');
        if (resetsPage) {
          merged.page = DEFAULT_WIDGET_LIST_QUERY.page;
        }
        return writeWidgetListQuery(prev, merged);
      });
    },
    [setSearchParams],
  );

  const clearAll = useCallback(() => {
    setSearchParams((prev) => writeWidgetListQuery(prev, DEFAULT_WIDGET_LIST_QUERY));
  }, [setSearchParams]);

  const filteredRows = useMemo(() => {
    const rows = buildWidgetRows(widgets, viewsByWidgetId, currentUserId);
    const filtered = filterWidgetRows(rows, query, currentUserId);
    return sortWidgetRows(filtered, query.sort, query.dir);
  }, [widgets, viewsByWidgetId, query, currentUserId]);

  const pageSlice = useMemo(
    () => paginateWidgetRows(filteredRows, query.page),
    [filteredRows, query.page],
  );

  const hasActiveFilters =
    query.q.trim() !== '' ||
    query.status !== 'all' ||
    query.embed !== 'all' ||
    query.ownership !== 'all';

  return { query, updateQuery, clearAll, filteredRows, pageSlice, hasActiveFilters };
}
