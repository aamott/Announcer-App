/**
 * Pure list model for the cross-widget Content hub
 * (`plan:overview-content-refresh`): search + widget/status filters + the
 * recently-edited default sort, plus URL query parse/serialize so filtered
 * views are shareable and attention items can deep-link (`/content?status=draft`).
 *
 * Status filter values are the four canonical scheduling groups from
 * `announcementGroups.ts` — the same language the runtime serving rule and the
 * widget page use — never the retired "unpublished" wording.
 */
import type { Announcement } from '@announceit/types';
import { announcementGroupOf, type AnnouncementGroup } from './announcementGroups.js';

export type ContentStatusFilter = 'all' | AnnouncementGroup;
export type ContentSortDir = 'asc' | 'desc';

export interface ContentListQuery {
  readonly q: string;
  readonly widget: string;
  readonly status: ContentStatusFilter;
  readonly dir: ContentSortDir;
}

export const DEFAULT_CONTENT_LIST_QUERY: ContentListQuery = {
  q: '',
  widget: 'all',
  status: 'all',
  dir: 'desc',
};

const STATUS_VALUES: readonly ContentStatusFilter[] = [
  'all',
  'live',
  'scheduled',
  'draft',
  'ended',
];

function isStatusFilter(value: string): value is ContentStatusFilter {
  return (STATUS_VALUES as readonly string[]).includes(value);
}

/** Parses URL search params into a normalized query, dropping defaults/unknowns. */
export function parseContentListQuery(params: URLSearchParams): ContentListQuery {
  const statusParam = params.get('status') ?? 'all';
  const dirParam = params.get('dir') ?? 'desc';
  return {
    q: params.get('q') ?? '',
    widget: params.get('widget') ?? 'all',
    status: isStatusFilter(statusParam) ? statusParam : 'all',
    dir: dirParam === 'asc' ? 'asc' : 'desc',
  };
}

/** Serializes a query onto existing params, omitting defaults to keep links clean. */
export function writeContentListQuery(
  prev: URLSearchParams,
  query: ContentListQuery,
): URLSearchParams {
  const next = new URLSearchParams(prev);
  const write = (key: string, value: string, fallback: string) => {
    if (value === fallback) next.delete(key);
    else next.set(key, value);
  };
  write('q', query.q.trim(), '');
  write('widget', query.widget, 'all');
  write('status', query.status, 'all');
  write('dir', query.dir, 'desc');
  return next;
}

/** True when search/widget/status narrow the list (sort direction is not a filter). */
export function hasActiveContentFilters(query: ContentListQuery): boolean {
  return query.q.trim() !== '' || query.widget !== 'all' || query.status !== 'all';
}

/**
 * Filters and sorts announcements for the hub list. Search matches title and
 * body case-insensitively; status matches the canonical scheduling group at
 * `now`; sort is by last-edited instant, descending (recently edited) unless
 * the user toggles the Edited column.
 */
export function filterContentRows(
  announcements: readonly Announcement[],
  query: ContentListQuery,
  now: number,
): Announcement[] {
  const needle = query.q.trim().toLowerCase();
  const filtered = announcements.filter((announcement) => {
    if (query.widget !== 'all' && announcement.widgetId !== query.widget) return false;
    if (query.status !== 'all' && announcementGroupOf(announcement, now) !== query.status) {
      return false;
    }
    if (needle) {
      const haystack = `${announcement.title}\n${announcement.content}`.toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });
  return filtered.sort((a, b) => {
    const delta = Date.parse(a.updatedAt) - Date.parse(b.updatedAt);
    return query.dir === 'asc' ? delta : -delta;
  });
}

/** Human-facing singular noun for the empty-results copy, per status filter. */
export function statusFilterNoun(status: ContentStatusFilter): string {
  switch (status) {
    case 'live':
      return 'live announcements';
    case 'scheduled':
      return 'scheduled announcements';
    case 'draft':
      return 'drafts';
    case 'ended':
      return 'ended announcements';
    default:
      return 'announcements';
  }
}
