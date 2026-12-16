import { describe, expect, it, vi } from 'vitest';
import type { Env } from './env.js';

vi.mock('./supabase.js', () => ({
  fetchWidget: vi.fn(async () => ({
    id: 'widget-1',
    owner_id: 'owner-1',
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

import { buildWidgetRuntimePayload } from './data.js';
import { buildAnnouncementFeedMarkup, buildEffectiveCss } from '@announceit/widget-renderer';
import { fetchPublishedAnnouncements } from './supabase.js';

const env = { DEFAULT_CACHE_TTL_SECONDS: '30' } satisfies Env;

/** Builds the content payload for the mocked active fixture widget. */
async function readyPayload() {
  return buildWidgetRuntimePayload(
    env,
    {
      id: 'widget-1',
      owner_id: 'owner-1',
      config: {
        themeId: 'midnight',
        tokens: { accentColor: '#abcdef' },
        customCss: '.owner-rule { color: red; }',
        maxItems: null,
        restrictedMessage: null,
      },
    },
    30,
  );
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

  it('uses includeUpTo before legacy maxItems for the content query and defensive cap', async () => {
    const widget = {
      id: 'widget-1',
      owner_id: 'owner-1',
      config: {
        themeId: 'midnight',
        tokens: {},
        customCss: null,
        maxItems: 9,
        includeUpTo: 2,
        visibleAtOnce: 1,
        layout: 'one-at-a-time',
        restrictedMessage: null,
      },
    };

    await buildWidgetRuntimePayload(env, widget, 30);

    expect(fetchPublishedAnnouncements).toHaveBeenCalledWith(env, 'widget-1', 2);
  });

  it('treats visibleAtOnce as presentation-only and never as a payload limit', async () => {
    const widget = {
      id: 'widget-1',
      owner_id: 'owner-1',
      config: {
        themeId: 'midnight',
        tokens: {},
        customCss: null,
        maxItems: null,
        includeUpTo: 6,
        visibleAtOnce: 1,
        layout: 'card-row',
        restrictedMessage: null,
      },
    };

    const payload = await buildWidgetRuntimePayload(env, widget, 30);

    expect(fetchPublishedAnnouncements).toHaveBeenCalledWith(env, 'widget-1', 6);
    expect(payload.rendered.markup).toContain('data-layout="card-row"');
    expect(payload.rendered.markup).not.toContain('visibleAtOnce');
  });

  it('renders Callout content without fetching the announcement feed', async () => {
    const widget = {
      id: 'widget-1',
      owner_id: 'owner-1',
      type: 'callout' as const,
      config: {
        themeId: 'midnight',
        tokens: {},
        customCss: null,
        maxItems: null,
        restrictedMessage: null,
        callout: { heading: 'Hello', body: 'Welcome', linkLabel: '', linkUrl: '' },
      },
    };

    const payload = await buildWidgetRuntimePayload(env, widget, 30);

    expect(fetchPublishedAnnouncements).not.toHaveBeenCalled();
    expect(payload.announcements).toEqual([]);
    expect(payload.rendered.markup).toContain('Hello');
    expect(payload.rendered.markup).toContain('Welcome');
    expect(payload.rendered.state).toBe('content');
  });
});
