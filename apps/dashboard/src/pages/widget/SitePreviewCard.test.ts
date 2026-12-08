/**
 * Focused unit tests for the pure live-preview content selection seam.
 *
 * The selector is the dashboard-side mirror of the runtime serving rule:
 * active widgets only, published items inside their half-open scheduling
 * window only, preserving feed order before applying `maxItems`.
 */
import { describe, expect, it } from 'vitest';
import type { Announcement, Widget } from '@announceit/types';
import { selectLivePreviewContent } from './SitePreviewCard.js';

const NOW = Date.parse('2026-06-11T12:00:00Z');

function makeWidget(overrides: Partial<Widget> = {}): Widget {
  return {
    id: 'w1',
    ownerId: 'owner-1',
    type: 'announcement',
    name: 'Homepage bar',
    config: { themeId: 'default', tokens: {}, customCss: null, maxItems: null },
    status: 'active',
    deletedAt: null,
    firstServedAt: '2026-03-01T00:00:00Z',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
    ...overrides,
  };
}

function makeAnnouncement(id: string, overrides: Partial<Announcement> = {}): Announcement {
  return {
    id,
    widgetId: 'w1',
    title: `Title ${id}`,
    content: `Body ${id}`,
    published: true,
    startsAt: null,
    endsAt: null,
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('selectLivePreviewContent', () => {
  it.each(['draft', 'archived'] as const)('returns no content for %s widgets', (status) => {
    const widget = makeWidget({ status });
    expect(selectLivePreviewContent(widget, [makeAnnouncement('live')], NOW)).toEqual([]);
  });

  it('selects only currently live announcements in feed order and strips preview fields', () => {
    const announcements = [
      makeAnnouncement('first-live'),
      makeAnnouncement('draft', { published: false }),
      makeAnnouncement('scheduled', { startsAt: '2026-06-12T00:00:00Z' }),
      makeAnnouncement('ended', { endsAt: '2026-06-11T12:00:00Z' }),
      makeAnnouncement('second-live', {
        startsAt: '2026-06-11T11:00:00Z',
        endsAt: '2026-06-12T00:00:00Z',
      }),
    ];

    expect(selectLivePreviewContent(makeWidget(), announcements, NOW)).toEqual([
      { title: 'Title first-live', content: 'Body first-live' },
      { title: 'Title second-live', content: 'Body second-live' },
    ]);
  });

  it('caps the selected live feed at maxItems', () => {
    const widget = makeWidget({
      config: { themeId: 'default', tokens: {}, customCss: null, maxItems: 2 },
    });
    const announcements = [
      makeAnnouncement('one'),
      makeAnnouncement('two'),
      makeAnnouncement('three'),
    ];

    const selected = selectLivePreviewContent(widget, announcements, NOW);
    expect(selected.map((item) => item.title)).toEqual(['Title one', 'Title two']);
  });
});
