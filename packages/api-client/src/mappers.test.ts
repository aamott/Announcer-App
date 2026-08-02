import { describe, expect, it } from 'vitest';
import { mapAnnouncement, mapWidget } from './mappers.js';

describe('row mappers', () => {
  it('maps a widget row to camelCase domain type', () => {
    const widget = mapWidget({
      id: 'w1',
      owner_id: 'u1',
      type: 'announcement',
      name: 'Main',
      config: { themeId: 'default', tokens: {}, customCss: null, customHtml: null, maxItems: null },
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-02T00:00:00Z',
    });
    expect(widget.ownerId).toBe('u1');
    expect(widget.createdAt).toBe('2026-01-01T00:00:00Z');
  });

  it('maps an announcement row', () => {
    const a = mapAnnouncement({
      id: 'a1',
      widget_id: 'w1',
      title: 'Hi',
      content: 'Body',
      published: true,
      sort_order: 2,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    });
    expect(a.widgetId).toBe('w1');
    expect(a.sortOrder).toBe(2);
  });
});
