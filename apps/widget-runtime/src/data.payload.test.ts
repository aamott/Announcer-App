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
  markFirstServedAt: vi.fn(),
}));

import { loadWidgetRuntimeState } from './data.js';
import { buildAnnouncementFeedMarkup, buildEffectiveCss } from '@announceit/widget-renderer';

const env = { DEFAULT_CACHE_TTL_SECONDS: '30' } satisfies Env;

/** Loads the ready payload, failing loudly for non-ready lifecycle states. */
async function readyPayload(widgetId = 'widget-1') {
  const result = await loadWidgetRuntimeState(env, widgetId, 30);
  if (result.kind !== 'ready') throw new Error(`expected ready payload, got ${result.kind}`);
  return result.payload;
}

describe('widget runtime rendered payload', () => {
  it('ships canonical CSS and escaped feed markup while retaining raw compatibility fields', async () => {
    const payload = await readyPayload();

    expect(payload).not.toBeNull();
    expect(payload?.announcements[0]?.title).toBe('<b>Unsafe</b>');
    expect(payload?.rendered.css).toContain('--aw-accent: #abcdef;');
    expect(payload?.rendered.css).toContain('.owner-rule { color: red; }');
    expect(payload?.rendered.markup).toContain('&lt;b&gt;Unsafe&lt;/b&gt;');
    expect(payload?.rendered.markup).toContain('A &amp; B');
    expect(payload?.rendered.markup).not.toContain('<b>Unsafe</b>');
    expect(payload?.rendered.state).toBe('content');
  });

  it('renders exactly the canonical shared-renderer output the designer preview uses', async () => {
    const payload = await readyPayload();

    // Exact-equality parity contract: the live payload is byte-identical to
    // what the canonical renderer produces for the same config + content, so
    // the designer preview (which embeds the same builders) cannot drift.
    expect(payload?.rendered.css).toBe(buildEffectiveCss(payload!.config));
    expect(payload?.rendered.markup).toBe(
      buildAnnouncementFeedMarkup(payload!.config, payload!.announcements),
    );
  });
});
