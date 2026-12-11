import { describe, expect, it } from 'vitest';
import type { Announcement, Widget } from '@announceit/types';
import { buildContentRows } from './contentRows.js';

function announcement(widgetId: string): Announcement {
  return {
    id: `announcement-${widgetId}`,
    widgetId,
    title: 'A notice',
    content: 'Details',
    published: true,
    startsAt: null,
    endsAt: null,
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

function widget(
  id: string,
  status: Widget['status'],
  firstServedAt: Widget['firstServedAt'],
): Widget {
  return {
    id,
    ownerId: 'owner-1',
    type: 'announcement',
    name: `Widget ${id}`,
    config: { themeId: 'default', tokens: {}, customCss: null, maxItems: null },
    status,
    deletedAt: null,
    firstServedAt,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('buildContentRows', () => {
  it('fails closed for unresolved or missing widget roles', () => {
    const result = buildContentRows({
      announcements: [announcement('w1'), announcement('w2')],
      widgets: [widget('w1', 'active', '2026-01-02T00:00:00.000Z')],
      roles: null,
      billableUsageBlocked: false,
    });

    expect(result.map(({ canEdit, canDelete }) => [canEdit, canDelete])).toEqual([
      [false, false],
      [false, false],
    ]);
    expect(result[1]).toMatchObject({ widgetName: 'Unknown widget', health: 'inactive' });
  });

  it('marks active embedded and never-served widgets accurately and keeps inactive state dominant', () => {
    const result = buildContentRows({
      announcements: [
        announcement('verified'),
        announcement('not-embedded'),
        announcement('archived'),
      ],
      widgets: [
        widget('verified', 'active', '2026-01-02T00:00:00.000Z'),
        widget('not-embedded', 'active', null),
        widget('archived', 'archived', '2026-01-02T00:00:00.000Z'),
      ],
      roles: new Map(),
      billableUsageBlocked: false,
    });

    expect(result.map(({ health }) => health)).toEqual(['verified', 'not-embedded', 'inactive']);
  });

  it('marks active widgets cap-restricted even when they were served before', () => {
    const result = buildContentRows({
      announcements: [announcement('restricted'), announcement('inactive')],
      widgets: [
        widget('restricted', 'active', '2026-01-02T00:00:00.000Z'),
        widget('inactive', 'draft', '2026-01-02T00:00:00.000Z'),
      ],
      roles: new Map(),
      billableUsageBlocked: true,
    });

    expect(result.map(({ health }) => health)).toEqual(['cap-restricted', 'inactive']);
  });

  it('grants row capabilities from the resolved role for that widget', () => {
    const result = buildContentRows({
      announcements: [announcement('manager'), announcement('viewer')],
      widgets: [
        widget('manager', 'active', '2026-01-02T00:00:00.000Z'),
        widget('viewer', 'active', '2026-01-02T00:00:00.000Z'),
      ],
      roles: new Map([
        ['manager', 'announcement_manager'],
        ['viewer', 'viewer'],
      ]),
      billableUsageBlocked: false,
    });

    expect(result.map(({ canEdit, canDelete }) => [canEdit, canDelete])).toEqual([
      [true, true],
      [false, false],
    ]);
  });
});
