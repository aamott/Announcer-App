import { describe, expect, it } from 'vitest';
import type { WidgetConfig } from '@announceit/types';
import {
  buildAnnouncementFeedMarkup,
  buildEffectiveCss,
  resolveTokens,
  themeById,
} from './index.js';

const config: WidgetConfig = {
  themeId: 'default',
  tokens: {},
  customCss: null,
  maxItems: null,
  restrictedMessage: null,
};

describe('widget renderer', () => {
  it('resolves theme values and appends custom CSS after the shared layout', () => {
    const css = buildEffectiveCss({
      ...config,
      themeId: 'midnight',
      tokens: { backgroundColor: '#123456' },
      customCss: '.announceit-widget { outline: 0; }',
    });

    expect(resolveTokens({ ...config, themeId: 'midnight' }).textColor).toBe('#eef1f5');
    expect(css).toContain('--aw-bg: #123456;');
    expect(css.trim().endsWith('.announceit-widget { outline: 0; }')).toBe(true);
  });

  it('normalizes an unknown theme and escapes all announcement user content', () => {
    const markup = buildAnnouncementFeedMarkup({ ...config, themeId: 'unknown-theme' }, [
      { title: '<script>alert(1)</script>', content: `'"&<>` },
    ]);

    expect(themeById('unknown-theme').id).toBe('default');
    expect(markup).toContain('announceit-theme-default');
    expect(markup).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(markup).toContain('&#39;&quot;&amp;&lt;&gt;');
    expect(markup).not.toContain('<script>alert(1)</script>');
  });

  it('returns an accessible empty-feed state', () => {
    const markup = buildAnnouncementFeedMarkup(config, []);
    expect(markup).toContain('data-announceit-state="empty"');
    expect(markup).toContain('role="status"');
    expect(markup).toContain('No announcements yet.');
  });
});
