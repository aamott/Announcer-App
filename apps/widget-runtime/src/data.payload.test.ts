import { describe, expect, it, vi } from 'vitest';
import type { Env } from './env.js';

vi.mock('./supabase.js', () => ({
  fetchWidget: vi.fn(async () => ({
    id: 'widget-1',
    config: {
      themeId: 'midnight',
      tokens: { accentColor: '#abcdef' },
      customCss: '.owner-rule { color: red; }',
      maxItems: null,
      restrictedMessage: null,
    },
  })),
  fetchPublishedAnnouncements: vi.fn(async () => [
    { id: 'announcement-1', title: '<b>Unsafe</b>', content: 'A & B', sortOrder: 0 },
  ]),
  insertUsageEvent: vi.fn(),
}));

import { loadWidgetPayload } from './data.js';

const env = { DEFAULT_CACHE_TTL_SECONDS: '30' } satisfies Env;

describe('widget runtime rendered payload', () => {
  it('ships canonical CSS and escaped feed markup while retaining raw compatibility fields', async () => {
    const payload = await loadWidgetPayload(env, 'widget-1', 30);

    expect(payload).not.toBeNull();
    expect(payload?.announcements[0]?.title).toBe('<b>Unsafe</b>');
    expect(payload?.rendered.css).toContain('--aw-accent: #abcdef;');
    expect(payload?.rendered.css).toContain('.owner-rule { color: red; }');
    expect(payload?.rendered.markup).toContain('&lt;b&gt;Unsafe&lt;/b&gt;');
    expect(payload?.rendered.markup).toContain('A &amp; B');
    expect(payload?.rendered.markup).not.toContain('<b>Unsafe</b>');
    expect(payload?.rendered.state).toBe('content');
  });
});
