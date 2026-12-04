import { describe, expect, it } from 'vitest';
import type { WidgetConfig } from '@announceit/types';
import {
  BASE_LAYOUT_CSS,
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

  it('annotates feed articles with their position for assistive technology', () => {
    const markup = buildAnnouncementFeedMarkup(config, [
      { title: 'One', content: 'a' },
      { title: 'Two', content: 'b' },
    ]);
    expect(markup).toContain('<article aria-posinset="1" aria-setsize="2">');
    expect(markup).toContain('<article aria-posinset="2" aria-setsize="2">');
  });

  it('scopes every base-layout selector below .announceit-widget so the host page is unaffected', () => {
    // Regression guard: the embed mounts this CSS directly into the host page
    // (no shadow DOM), so no rule may leak — in particular no bare universal
    // or element selectors. Custom CSS stays powerful by design, but the
    // renderer's own defaults must not.
    const selectors = [...BASE_LAYOUT_CSS.matchAll(/(^|\})\s*([^{}]+)\{/g)].map((match) =>
      match[2]!.trim(),
    );
    expect(selectors.length).toBeGreaterThan(0);
    for (const selector of selectors) {
      for (const part of selector.split(',')) {
        expect(part.trim().startsWith('.announceit-widget')).toBe(true);
      }
    }
    expect(BASE_LAYOUT_CSS).not.toMatch(/(^|\n)\s*\*/);
  });

  it('scopes the generated custom-properties block to the widget root', () => {
    const css = buildEffectiveCss({ ...config, customCss: null });
    expect(css.startsWith('.announceit-widget {')).toBe(true);
  });
});
