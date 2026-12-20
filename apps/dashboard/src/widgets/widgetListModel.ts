/**
 * Shared row model + URL-synced query state for the widgets list
 * (`plan:widgets-table`, plans/ui-overhaul/02-widgets-page.md — Approach C).
 *
 * Both presentations — the real table at ≥768px and the stacked row-cards
 * below 768px — consume the SAME row model built here, so filtering, sorting,
 * pinning, and lifecycle semantics can never fork between layouts. Everything
 * in this module is pure and unit-testable; the page owns the wiring.
 *
 * URL contract: `/widgets?q=…&status=…&embed=…&ownership=…&sort=…&dir=…&page=…` with every
 * parameter omitted at its default, so shared links stay clean and browser
 * back/forward reconstructs the exact view.
 */
import type { Widget, WidgetStatus } from '@announceit/types';

// ---------------------------------------------------------------------------
// Query state
// ---------------------------------------------------------------------------

type StatusFilter = 'all' | WidgetStatus;
type EmbedFilter = 'all' | 'verified' | 'unverified';
type OwnershipFilter = 'all' | 'owned' | 'shared';
export type WidgetSortKey = 'name' | 'status' | 'embed' | 'views' | 'created' | 'updated';
export type WidgetSortDir = 'asc' | 'desc';

export interface WidgetListQuery {
  readonly q: string;
  readonly status: StatusFilter;
  readonly embed: EmbedFilter;
  readonly ownership: OwnershipFilter;
  readonly sort: WidgetSortKey;
  readonly dir: WidgetSortDir;
  /** 1-based page number. */
  readonly page: number;
}

export const DEFAULT_WIDGET_LIST_QUERY: WidgetListQuery = {
  q: '',
  status: 'all',
  embed: 'all',
  ownership: 'all',
  // Default order: most recently updated first (setup-incomplete pinning is
  // applied on top of any sort — see `sortWidgetRows`).
  sort: 'updated',
  dir: 'desc',
  page: 1,
};

const WIDGETS_PAGE_SIZE = 25;

const SORT_KEYS: ReadonlySet<string> = new Set([
  'name',
  'status',
  'embed',
  'views',
  'created',
  'updated',
]);
const STATUS_FILTERS: ReadonlySet<string> = new Set(['all', 'active', 'draft', 'archived']);
const EMBED_FILTERS: ReadonlySet<string> = new Set(['all', 'verified', 'unverified']);
const OWNERSHIP_FILTERS: ReadonlySet<string> = new Set(['all', 'owned', 'shared']);

/**
 * Parses URL search params into a normalized query. Unknown or malformed
 * values fall back to defaults rather than producing a broken view from a
 * hand-edited or stale link.
 */
export function parseWidgetListQuery(params: URLSearchParams): WidgetListQuery {
  const q = params.get('q') ?? DEFAULT_WIDGET_LIST_QUERY.q;

  const statusParam = params.get('status') ?? '';
  const status = (
    STATUS_FILTERS.has(statusParam) ? statusParam : DEFAULT_WIDGET_LIST_QUERY.status
  ) as StatusFilter;

  const embedParam = params.get('embed') ?? '';
  const embed = (
    EMBED_FILTERS.has(embedParam) ? embedParam : DEFAULT_WIDGET_LIST_QUERY.embed
  ) as EmbedFilter;

  const ownershipParam = params.get('ownership') ?? '';
  const ownership = (
    OWNERSHIP_FILTERS.has(ownershipParam) ? ownershipParam : DEFAULT_WIDGET_LIST_QUERY.ownership
  ) as OwnershipFilter;

  const sortParam = params.get('sort') ?? '';
  const sort = (
    SORT_KEYS.has(sortParam) ? sortParam : DEFAULT_WIDGET_LIST_QUERY.sort
  ) as WidgetSortKey;

  const dirParam = params.get('dir') ?? '';
  const dir: WidgetSortDir =
    dirParam === 'asc' || dirParam === 'desc' ? dirParam : DEFAULT_WIDGET_LIST_QUERY.dir;

  const pageParam = Number.parseInt(params.get('page') ?? '', 10);
  const page =
    Number.isFinite(pageParam) && pageParam >= 1 ? pageParam : DEFAULT_WIDGET_LIST_QUERY.page;

  return { q, status, embed, ownership, sort, dir, page };
}

/**
 * Serializes a query into search params, omitting every value sitting at its
 * default so URLs stay minimal (`/widgets` is the unfiltered default view).
 * Returns a copy of the passed params so unrelated params survive.
 */
export function writeWidgetListQuery(
  params: URLSearchParams,
  query: WidgetListQuery,
): URLSearchParams {
  const next = new URLSearchParams(params);

  const write = (key: string, value: string, isDefault: boolean) => {
    if (isDefault) {
      next.delete(key);
    } else {
      next.set(key, value);
    }
  };

  write('q', query.q, query.q === DEFAULT_WIDGET_LIST_QUERY.q);
  write('status', query.status, query.status === DEFAULT_WIDGET_LIST_QUERY.status);
  write('embed', query.embed, query.embed === DEFAULT_WIDGET_LIST_QUERY.embed);
  write('ownership', query.ownership, query.ownership === DEFAULT_WIDGET_LIST_QUERY.ownership);
  write('sort', query.sort, query.sort === DEFAULT_WIDGET_LIST_QUERY.sort);
  write('dir', query.dir, query.dir === DEFAULT_WIDGET_LIST_QUERY.dir);
  write('page', String(query.page), query.page === DEFAULT_WIDGET_LIST_QUERY.page);

  return next;
}

// ---------------------------------------------------------------------------
// Row model
// ---------------------------------------------------------------------------

/**
 * One row of the widgets list. `views` is the current-calendar-month rollup:
 * `null` means the second-pass aggregation has not loaded or failed, in which
 * case cells render `–` and the table never blocks on it.
 */
export interface WidgetRow {
  readonly widget: Widget;
  /**
   * Setup-incomplete per the approved pinning rule: live but never served to a
   * browser-originated embed request. Pinned above the sort order, tinted, and
   * badged with the setup cue.
   */
  readonly setupIncomplete: boolean;
  /** Factual embed-serve verification: `firstServedAt !== null`. */
  readonly embedVerified: boolean;
  readonly views: number | null;
}

/**
 * Builds the shared row model from widgets and the second-pass views rollup.
 *
 * @param widgets - Visible widgets (soft-deleted tombstones are already
 *   excluded upstream by the list query).
 * @param viewsByWidgetId - Per-widget monthly views, or `null` while the
 *   rollup is unavailable/loading (every row degrades to `–`).
 * @param currentUserId - Signed-in account id; setup-incomplete pinning/cues
 *   are owner-only, so shared widgets never pin. When omitted (pure-model
 *   tests), every active unserved widget counts.
 */
export function buildWidgetRows(
  widgets: readonly Widget[],
  viewsByWidgetId: ReadonlyMap<string, number> | null,
  currentUserId?: string,
): WidgetRow[] {
  return widgets.map((widget) => ({
    widget,
    setupIncomplete:
      widget.firstServedAt === null &&
      widget.status === 'active' &&
      (currentUserId === undefined || widget.ownerId === currentUserId),
    embedVerified: widget.firstServedAt !== null,
    // A loaded rollup with no events for this widget means zero views this
    // month (a fact), while a missing rollup means unknown (renders `–`).
    views: viewsByWidgetId === null ? null : (viewsByWidgetId.get(widget.id) ?? 0),
  }));
}

/** Applies search, status, embed, and ownership filters. Search is case-insensitive. */
export function filterWidgetRows(
  rows: readonly WidgetRow[],
  query: WidgetListQuery,
  currentUserId?: string,
): WidgetRow[] {
  const needle = query.q.trim().toLowerCase();
  return rows.filter((row) => {
    if (needle !== '' && !row.widget.name.toLowerCase().includes(needle)) {
      return false;
    }
    if (query.status !== 'all' && row.widget.status !== query.status) {
      return false;
    }
    if (query.embed === 'verified' && !row.embedVerified) {
      return false;
    }
    if (query.embed === 'unverified' && row.embedVerified) {
      return false;
    }
    if (query.ownership !== 'all') {
      if (!currentUserId) return false;
      const isOwned = row.widget.ownerId === currentUserId;
      if (query.ownership === 'owned' && !isOwned) return false;
      if (query.ownership === 'shared' && isOwned) return false;
    }
    return true;
  });
}

/** Lifecycle grouping order for the Status column sort. */
const STATUS_SORT_ORDER: Record<WidgetStatus, number> = {
  active: 0,
  draft: 1,
  archived: 2,
};

/**
 * Compares nullable numbers so unknowns sort last in BOTH directions — `–` is
 * missing data, not a small number, and must not masquerade as zero. The
 * numeric comparison itself is unsigned; the caller applies direction.
 */
function compareNullableNumbers(a: number | null, b: number | null): number | null {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return null;
}

/**
 * Sorts rows by the requested column. Setup-incomplete rows are pinned above
 * the sort order in every sort — activation problems must surface without the
 * user knowing the filter exists — and ties fall back to name order so the
 * row order is stable across reloads.
 */
export function sortWidgetRows(
  rows: readonly WidgetRow[],
  sort: WidgetSortKey,
  dir: WidgetSortDir,
): WidgetRow[] {
  const sign = dir === 'asc' ? 1 : -1;

  const compare = (a: WidgetRow, b: WidgetRow): number => {
    switch (sort) {
      case 'name':
        return sign * a.widget.name.localeCompare(b.widget.name);
      case 'status':
        return sign * (STATUS_SORT_ORDER[a.widget.status] - STATUS_SORT_ORDER[b.widget.status]);
      case 'embed':
        return sign * (Number(a.embedVerified) - Number(b.embedVerified));
      case 'views': {
        const nullOrder = compareNullableNumbers(a.views, b.views);
        // Null placement is direction-independent (always last); only real
        // numbers honor the requested direction.
        if (nullOrder !== null) {
          return nullOrder;
        }
        return sign * ((a.views as number) - (b.views as number));
      }
      case 'created':
        return sign * (Date.parse(a.widget.createdAt) - Date.parse(b.widget.createdAt));
      case 'updated':
      default:
        return sign * (Date.parse(a.widget.updatedAt) - Date.parse(b.widget.updatedAt));
    }
  };

  return [...rows].sort((a, b) => {
    // Pinning beats sorting in both directions.
    if (a.setupIncomplete !== b.setupIncomplete) {
      return a.setupIncomplete ? -1 : 1;
    }
    const primary = compare(a, b);
    if (primary !== 0) {
      return primary;
    }
    return a.widget.name.localeCompare(b.widget.name) || a.widget.id.localeCompare(b.widget.id);
  });
}

export interface WidgetPage {
  readonly rows: WidgetRow[];
  /** The clamped page actually rendered (a stale deep-link page can be too high). */
  readonly page: number;
  readonly pageCount: number;
  readonly total: number;
}

/** Slices one page of rows, clamping out-of-range pages to the last valid one. */
export function paginateWidgetRows(
  rows: readonly WidgetRow[],
  page: number,
  pageSize: number = WIDGETS_PAGE_SIZE,
): WidgetPage {
  const total = rows.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const clamped = Math.min(Math.max(1, page), pageCount);
  const start = (clamped - 1) * pageSize;
  return {
    rows: rows.slice(start, start + pageSize),
    page: clamped,
    pageCount,
    total,
  };
}

// ---------------------------------------------------------------------------
// Display copy (canonical status language + factual embed copy)
// ---------------------------------------------------------------------------

export interface StatusBadgeCopy {
  readonly label: string;
  readonly tone: 'success' | 'neutral';
}

/**
 * Canonical lifecycle badges for the list: uniform scanline, every status
 * badged. `active` is "● Live" (success), `draft` "○ Draft" and `archived` is
 * a plain neutral badge. The restricted spending-cap overlay is deliberately
 * NOT presented here — it is not a lifecycle status.
 */
export function statusBadgeCopy(status: WidgetStatus): StatusBadgeCopy {
  switch (status) {
    case 'active':
      return { label: '● Live', tone: 'success' };
    case 'draft':
      return { label: '○ Draft', tone: 'neutral' };
    case 'archived':
    default:
      return { label: 'Archived', tone: 'neutral' };
  }
}

export interface EmbedBadgeCopy {
  readonly label: string;
  readonly tone: 'neutral' | 'warning';
  readonly title: string;
}

/**
 * Factual embed-state copy. `firstServedAt` evidence only: "verified" reports
 * the first recorded browser-embed serve and never claims installation on a
 * particular page. The warning tone is reserved for ACTIVE widgets that never
 * served — a draft or archived widget not serving is expected, not a problem.
 */
export function embedBadgeCopy(widget: Widget, embedVerified: boolean): EmbedBadgeCopy {
  if (embedVerified && widget.firstServedAt) {
    const when = new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(widget.firstServedAt));
    return {
      label: '✓ Verified',
      tone: 'neutral',
      title: `First browser serve recorded ${when}`,
    };
  }
  return {
    label: '⚠ Not serving',
    tone: widget.status === 'active' ? 'warning' : 'neutral',
    title:
      widget.status === 'active'
        ? 'No browser serve yet — finish setup'
        : `No browser serve yet — expected while ${widget.status}`,
  };
}

/**
 * Plain-language access subline for shared widgets. Owner names are NOT
 * available until `plan:collaboration-inbox` lands account membership data, so
 * the subline carries the capability language only — never a fake owner name.
 * Owned widgets are the norm and get no subline.
 */
export function accessSubline(role: string | null): string | null {
  switch (role) {
    case 'editor':
      return 'Shared with you · you can edit this widget';
    case 'announcement_manager':
      return 'Shared with you · you can manage announcements';
    case 'viewer':
      return 'Shared with you · you can view only';
    default:
      return null;
  }
}
