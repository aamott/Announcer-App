/**
 * Unit tests for the widgets-list row model and URL query state
 * (`plan:widgets-table`). These cover the filtering/sorting/pinning/pagination
 * rules both presentations depend on, plus the URL contract.
 */
import { describe, expect, it } from 'vitest';
import type { Widget } from '@announceit/types';
import {
  accessSubline,
  buildWidgetRows,
  DEFAULT_WIDGET_LIST_QUERY,
  embedBadgeCopy,
  filterWidgetRows,
  paginateWidgetRows,
  parseWidgetListQuery,
  sortWidgetRows,
  statusBadgeCopy,
  writeWidgetListQuery,
  type WidgetListQuery,
} from './widgetListModel.js';

let counter = 0;
function makeWidget(overrides: Partial<Widget> = {}): Widget {
  counter += 1;
  return {
    id: overrides.id ?? `w${counter}`,
    ownerId: 'owner-1',
    type: 'announcement',
    name: `Widget ${counter}`,
    config: { themeId: 'default', tokens: {}, customCss: null, maxItems: null },
    status: 'active',
    deletedAt: null,
    firstServedAt: '2026-03-01T00:00:00Z',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
    ...overrides,
  };
}

function query(patch: Partial<WidgetListQuery> = {}): WidgetListQuery {
  return { ...DEFAULT_WIDGET_LIST_QUERY, ...patch };
}

describe('parseWidgetListQuery', () => {
  it('returns defaults for an empty param set', () => {
    expect(parseWidgetListQuery(new URLSearchParams())).toEqual(DEFAULT_WIDGET_LIST_QUERY);
  });

  it('parses a full query string', () => {
    const params = new URLSearchParams(
      'q=spring&status=active&embed=unverified&ownership=shared&sort=views&dir=desc&page=2',
    );
    expect(parseWidgetListQuery(params)).toEqual({
      q: 'spring',
      status: 'active',
      embed: 'unverified',
      ownership: 'shared',
      sort: 'views',
      dir: 'desc',
      page: 2,
    });
  });

  it('falls back to defaults for malformed values', () => {
    const params = new URLSearchParams(
      'status=bogus&embed=nope&ownership=other&sort=hacked&dir=sideways&page=-3',
    );
    expect(parseWidgetListQuery(params)).toEqual(DEFAULT_WIDGET_LIST_QUERY);
  });
});

describe('writeWidgetListQuery', () => {
  it('omits every parameter sitting at its default', () => {
    const params = writeWidgetListQuery(new URLSearchParams(), DEFAULT_WIDGET_LIST_QUERY);
    expect(params.toString()).toBe('');
  });

  it('round-trips a non-default query', () => {
    const original = query({
      q: 'spring',
      status: 'draft',
      embed: 'verified',
      ownership: 'shared',
      sort: 'name',
      dir: 'asc',
      page: 3,
    });
    const params = writeWidgetListQuery(new URLSearchParams(), original);
    expect(parseWidgetListQuery(params)).toEqual(original);
  });

  it('clears stale params when values return to defaults', () => {
    const dirty = new URLSearchParams('q=x&status=draft&page=4');
    const params = writeWidgetListQuery(dirty, DEFAULT_WIDGET_LIST_QUERY);
    expect(params.toString()).toBe('');
  });
});

describe('buildWidgetRows', () => {
  it('marks setup-incomplete only when active AND never served', () => {
    const rows = buildWidgetRows(
      [
        makeWidget({ id: 'a', firstServedAt: null, status: 'active' }),
        makeWidget({ id: 'b', firstServedAt: null, status: 'draft' }),
        makeWidget({ id: 'c', firstServedAt: '2026-03-01T00:00:00Z', status: 'active' }),
      ],
      null,
    );
    expect(rows.find((r) => r.widget.id === 'a')?.setupIncomplete).toBe(true);
    expect(rows.find((r) => r.widget.id === 'b')?.setupIncomplete).toBe(false);
    expect(rows.find((r) => r.widget.id === 'c')?.setupIncomplete).toBe(false);
  });

  it('scopes setup-incomplete to widgets owned by the current user', () => {
    const rows = buildWidgetRows(
      [
        makeWidget({ id: 'mine', firstServedAt: null, ownerId: 'current-user' }),
        makeWidget({ id: 'shared', firstServedAt: null, ownerId: 'another-user' }),
      ],
      null,
      'current-user',
    );
    expect(rows.find((r) => r.widget.id === 'mine')?.setupIncomplete).toBe(true);
    expect(rows.find((r) => r.widget.id === 'shared')?.setupIncomplete).toBe(false);
  });

  it('treats a missing rollup as unknown but a loaded rollup without events as zero', () => {
    const widget = makeWidget({ id: 'a' });
    const [unknown] = buildWidgetRows([widget], null);
    expect(unknown?.views).toBeNull();
    const [zero] = buildWidgetRows([widget], new Map());
    expect(zero?.views).toBe(0);
    const [counted] = buildWidgetRows([widget], new Map([['a', 42]]));
    expect(counted?.views).toBe(42);
  });
});

describe('filterWidgetRows', () => {
  const rows = buildWidgetRows(
    [
      makeWidget({ id: 'a', name: 'Spring Sale', status: 'active' }),
      makeWidget({ id: 'b', name: 'spring cleaning', status: 'draft' }),
      makeWidget({ id: 'c', name: 'Fall promo', status: 'archived', firstServedAt: null }),
    ],
    null,
  );

  it('matches the name case-insensitively', () => {
    const result = filterWidgetRows(rows, query({ q: 'SPRING' }));
    expect(result.map((r) => r.widget.id)).toEqual(['a', 'b']);
  });

  it('filters by lifecycle status', () => {
    const result = filterWidgetRows(rows, query({ status: 'archived' }));
    expect(result.map((r) => r.widget.id)).toEqual(['c']);
  });

  it('filters by factual embed state', () => {
    expect(filterWidgetRows(rows, query({ embed: 'verified' })).map((r) => r.widget.id)).toEqual([
      'a',
      'b',
    ]);
    expect(filterWidgetRows(rows, query({ embed: 'unverified' })).map((r) => r.widget.id)).toEqual([
      'c',
    ]);
  });

  it('combines search and filters', () => {
    const result = filterWidgetRows(rows, query({ q: 'spring', status: 'draft' }));
    expect(result.map((r) => r.widget.id)).toEqual(['b']);
  });

  it('filters owned and shared widgets by the signed-in user and composes with other filters', () => {
    const mixedRows = buildWidgetRows(
      [
        makeWidget({
          id: 'owned-draft',
          ownerId: 'current-user',
          name: 'Spring owned',
          status: 'draft',
        }),
        makeWidget({
          id: 'shared-draft',
          ownerId: 'another-user',
          name: 'Spring shared',
          status: 'draft',
        }),
        makeWidget({
          id: 'shared-live',
          ownerId: 'another-user',
          name: 'Spring live',
          status: 'active',
        }),
      ],
      null,
    );

    expect(
      filterWidgetRows(mixedRows, query({ ownership: 'owned' }), 'current-user').map(
        (row) => row.widget.id,
      ),
    ).toEqual(['owned-draft']);
    expect(
      filterWidgetRows(
        mixedRows,
        query({ q: 'spring', status: 'draft', ownership: 'shared' }),
        'current-user',
      ).map((row) => row.widget.id),
    ).toEqual(['shared-draft']);
    expect(
      filterWidgetRows(mixedRows, query({ ownership: 'shared' })).map((row) => row.widget.id),
    ).toEqual([]);
  });
});

describe('sortWidgetRows', () => {
  const rows = buildWidgetRows(
    [
      makeWidget({ id: 'mid', name: 'Beta', updatedAt: '2026-01-05T00:00:00Z' }),
      // Setup-incomplete: must pin above every sort order.
      makeWidget({
        id: 'pin',
        name: 'Zulu',
        firstServedAt: null,
        updatedAt: '2026-01-01T00:00:00Z',
      }),
      makeWidget({ id: 'new', name: 'Alpha', updatedAt: '2026-01-10T00:00:00Z' }),
    ],
    null,
  );

  it('pins setup-incomplete rows first in every sort and direction', () => {
    for (const [sort, dir] of [
      ['name', 'asc'],
      ['name', 'desc'],
      ['updated', 'desc'],
      ['updated', 'asc'],
    ] as const) {
      const sorted = sortWidgetRows(rows, sort, dir);
      expect(sorted[0]?.widget.id).toBe('pin');
    }
  });

  it('sorts by name honoring direction', () => {
    const asc = sortWidgetRows(rows, 'name', 'asc').map((r) => r.widget.id);
    expect(asc).toEqual(['pin', 'new', 'mid']);
    const desc = sortWidgetRows(rows, 'name', 'desc').map((r) => r.widget.id);
    expect(desc).toEqual(['pin', 'mid', 'new']);
  });

  it('sorts by updated descending in the default direction', () => {
    const sorted = sortWidgetRows(rows, 'updated', 'desc').map((r) => r.widget.id);
    expect(sorted).toEqual(['pin', 'new', 'mid']);
  });

  it('sorts unknown views last in BOTH directions', () => {
    // Null/number mixes can't arise from `buildWidgetRows` (the rollup is either
    // present for every row or absent for all), but the comparator defends the
    // invariant regardless: `–` is missing data, never a small number.
    const manual = [
      { widget: makeWidget({ id: 'v10' }), setupIncomplete: false, embedVerified: true, views: 10 },
      {
        widget: makeWidget({ id: 'v-none' }),
        setupIncomplete: false,
        embedVerified: true,
        views: null,
      },
      { widget: makeWidget({ id: 'v5' }), setupIncomplete: false, embedVerified: true, views: 5 },
    ];
    expect(sortWidgetRows(manual, 'views', 'desc').map((r) => r.widget.id)).toEqual([
      'v10',
      'v5',
      'v-none',
    ]);
    expect(sortWidgetRows(manual, 'views', 'asc').map((r) => r.widget.id)).toEqual([
      'v5',
      'v10',
      'v-none',
    ]);
  });

  it('treats a widget missing from a loaded rollup as zero views', () => {
    const rows = buildWidgetRows(
      [makeWidget({ id: 'v10' }), makeWidget({ id: 'v-zero' })],
      new Map([['v10', 10]]),
    );
    expect(rows.find((r) => r.widget.id === 'v-zero')?.views).toBe(0);
  });
});

describe('paginateWidgetRows', () => {
  const rows = buildWidgetRows(
    Array.from({ length: 30 }, (_, index) => makeWidget({ id: `w${index}` })),
    null,
  );

  it('slices pages of 25 by default', () => {
    const page1 = paginateWidgetRows(rows, 1);
    expect(page1.rows).toHaveLength(25);
    expect(page1.pageCount).toBe(2);
    const page2 = paginateWidgetRows(rows, 2);
    expect(page2.rows).toHaveLength(5);
    expect(page2.total).toBe(30);
  });

  it('clamps out-of-range pages to the last valid page', () => {
    const clamped = paginateWidgetRows(rows, 99);
    expect(clamped.page).toBe(2);
    expect(clamped.rows).toHaveLength(5);
  });

  it('reports a single empty page for no rows', () => {
    const empty = paginateWidgetRows([], 1);
    expect(empty.pageCount).toBe(1);
    expect(empty.rows).toHaveLength(0);
  });
});

describe('statusBadgeCopy', () => {
  it('uses canonical language without a restricted pseudo-status', () => {
    expect(statusBadgeCopy('active').label).toBe('● Live');
    expect(statusBadgeCopy('draft').label).toBe('○ Draft');
    expect(statusBadgeCopy('archived').label).toBe('Archived');
  });
});

describe('embedBadgeCopy', () => {
  it('reports verified serves factually', () => {
    const copy = embedBadgeCopy(makeWidget({ firstServedAt: '2026-03-03T12:00:00Z' }), true);
    expect(copy.label).toBe('✓ Verified');
    expect(copy.title).toContain('First browser serve recorded');
  });

  it('warns only for ACTIVE widgets that never served', () => {
    const active = embedBadgeCopy(makeWidget({ firstServedAt: null, status: 'active' }), false);
    expect(active.tone).toBe('warning');
    const draft = embedBadgeCopy(makeWidget({ firstServedAt: null, status: 'draft' }), false);
    expect(draft.tone).toBe('neutral');
  });
});

describe('accessSubline', () => {
  it('renders plain-language capability copy for collaborator roles only', () => {
    expect(accessSubline('editor')).toContain('you can edit this widget');
    expect(accessSubline('announcement_manager')).toContain('you can manage announcements');
    expect(accessSubline('viewer')).toContain('you can view only');
    // Owner is the norm: no subline, and never a fake owner name.
    expect(accessSubline('owner')).toBeNull();
    expect(accessSubline(null)).toBeNull();
  });
});
