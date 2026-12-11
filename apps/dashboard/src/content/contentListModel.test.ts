import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONTENT_LIST_QUERY,
  filterContentRows,
  parseContentListQuery,
  writeContentListQuery,
  type ContentListQuery,
} from './contentListModel.js';
import type { Announcement } from '@announceit/types';

const NOW = Date.parse('2030-06-15T12:00:00Z');

function announcement(id: string, overrides: Partial<Announcement> = {}): Announcement {
  return {
    id,
    widgetId: 'widget-a',
    title: `Title ${id}`,
    content: `Body ${id}`,
    published: true,
    startsAt: null,
    endsAt: null,
    sortOrder: 0,
    createdAt: '2030-06-01T00:00:00Z',
    updatedAt: '2030-06-01T00:00:00Z',
    ...overrides,
  };
}

describe('parseContentListQuery', () => {
  it('normalizes unknown status and direction values while preserving other filters', () => {
    expect(
      parseContentListQuery(
        new URLSearchParams('q=welcome&widget=widget-a&status=unpublished&dir=sideways'),
      ),
    ).toEqual({ q: 'welcome', widget: 'widget-a', status: 'all', dir: 'desc' });
  });

  it('uses defaults for missing query parameters', () => {
    expect(parseContentListQuery(new URLSearchParams())).toEqual(DEFAULT_CONTENT_LIST_QUERY);
  });
});

describe('writeContentListQuery', () => {
  it('trims search, omits defaults, and preserves unrelated parameters', () => {
    const previous = new URLSearchParams('tab=content&q=old&status=draft');
    const query: ContentListQuery = {
      q: '  launch update  ',
      widget: 'all',
      status: 'all',
      dir: 'desc',
    };

    expect(writeContentListQuery(previous, query).toString()).toBe('tab=content&q=launch+update');
    expect(previous.toString()).toBe('tab=content&q=old&status=draft');
  });

  it('serializes active filters and ascending sort direction', () => {
    const query: ContentListQuery = {
      q: '',
      widget: 'widget-b',
      status: 'scheduled',
      dir: 'asc',
    };

    expect(writeContentListQuery(new URLSearchParams(), query).toString()).toBe(
      'widget=widget-b&status=scheduled&dir=asc',
    );
  });
});

describe('filterContentRows', () => {
  const rows = [
    announcement('newest', { updatedAt: '2030-06-14T00:00:00Z', title: 'Release Notes' }),
    announcement('oldest', {
      widgetId: 'widget-b',
      updatedAt: '2030-06-10T00:00:00Z',
      content: 'A launch notice',
    }),
    announcement('scheduled', {
      published: true,
      startsAt: '2030-06-16T00:00:00Z',
      updatedAt: '2030-06-12T00:00:00Z',
      title: 'Future launch',
    }),
  ];

  it('combines case-insensitive title/body search with widget and status filters', () => {
    expect(
      filterContentRows(
        rows,
        { q: ' LAUNCH ', widget: 'widget-b', status: 'live', dir: 'desc' },
        NOW,
      ).map((row) => row.id),
    ).toEqual(['oldest']);
  });

  it('sorts by last-edited time newest-first by default and oldest-first when toggled', () => {
    const newestFirst = filterContentRows(rows, DEFAULT_CONTENT_LIST_QUERY, NOW);
    const oldestFirst = filterContentRows(rows, { ...DEFAULT_CONTENT_LIST_QUERY, dir: 'asc' }, NOW);

    expect(newestFirst.map((row) => row.id)).toEqual(['newest', 'scheduled', 'oldest']);
    expect(oldestFirst.map((row) => row.id)).toEqual(['oldest', 'scheduled', 'newest']);
    expect(rows.map((row) => row.id)).toEqual(['newest', 'oldest', 'scheduled']);
  });
});
