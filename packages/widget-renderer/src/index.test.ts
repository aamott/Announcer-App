import { describe, expect, it } from 'vitest';
import type { WidgetConfig } from '@announceit/types';
import {
  BASE_LAYOUT_CSS,
  WIDGET_BROWSING_SCRIPT,
  buildAnnouncementFeedMarkup,
  buildCalloutMarkup,
  buildEffectiveCss,
  buildWidgetMarkup,
  CSS_VAR_BY_TOKEN,
  isSafeTokenValue,
  resolveTokens,
  TOKEN_BY_CSS_VAR,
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

  it('sanitizes custom CSS at the canonical effective-CSS boundary', () => {
    const css = buildEffectiveCss({
      ...config,
      customCss:
        '@import url("https://evil.example/x.css"); .banner{background:url(https://evil.example/pixel);color:red}',
    });

    expect(css).not.toContain('https://evil.example');
    expect(css).not.toContain('@import');
    expect(css).toContain('background:none');
    expect(css).toContain('color:red');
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

  it('escapes Callout fields and emits only safe links', () => {
    const markup = buildCalloutMarkup({
      ...config,
      callout: {
        heading: '<img src=x>',
        body: `A & B <script>`,
        linkLabel: 'Read "more"',
        linkUrl: 'https://example.com/?a=1&b=2',
      },
    });

    expect(markup).toContain('&lt;img src=x&gt;');
    expect(markup).toContain('A &amp; B &lt;script&gt;');
    expect(markup).toContain('Read &quot;more&quot;');
    expect(markup).toContain('href="https://example.com/?a=1&amp;b=2"');
    expect(markup).not.toContain('<script>');

    const unsafe = buildCalloutMarkup({
      ...config,
      callout: {
        heading: 'Safe text',
        body: '',
        linkLabel: 'Click',
        linkUrl: 'javascript:alert(1)',
      },
    });
    expect(unsafe).not.toContain('<a ');
    expect(unsafe).not.toContain('javascript:');
  });

  it('returns an accessible empty-feed state', () => {
    const markup = buildAnnouncementFeedMarkup(config, []);
    expect(markup).toContain('data-announceit-state="empty"');
    expect(markup).toContain('role="status"');
    expect(markup).toContain('No announcements yet.');
  });

  it.each(['blog', 'faq'] as const)(
    'renders full escaped %s entries in native disclosures',
    (type) => {
      const entries = [
        { title: 'Why <em>this?</em>', content: 'Paragraph one.\n\nParagraph & two.' },
      ];
      const markup = buildWidgetMarkup(type, config, entries);
      expect(markup).toContain(
        '<details class="announceit-entry"><summary>Why &lt;em&gt;this?&lt;/em&gt;</summary>',
      );
      expect(markup).toContain('<p>Paragraph one.\n\nParagraph &amp; two.</p>');
      expect(buildWidgetMarkup(type, config, entries, { openEntries: true })).toContain(
        '<details class="announceit-entry" open>',
      );
      expect(buildWidgetMarkup(type, config, [])).toContain('role="status"');
      expect(buildEffectiveCss(config, type)).toContain('.announceit-entry');
      expect(buildEffectiveCss(config)).not.toContain('.announceit-entry');
    },
  );

  it('annotates feed articles with their position for assistive technology', () => {
    const markup = buildAnnouncementFeedMarkup(config, [
      { title: 'One', content: 'a' },
      { title: 'Two', content: 'b' },
    ]);
    expect(markup).toContain(
      '<article class="announceit-feed-item" aria-posinset="1" aria-setsize="2">',
    );
    expect(markup).toContain(
      '<article class="announceit-feed-item" aria-posinset="2" aria-setsize="2">',
    );
  });

  it('scopes every base-layout selector below .announceit-widget so the host page is unaffected', () => {
    // Regression guard: the embed mounts this CSS directly into the host page
    // (no shadow DOM), so no rule may leak — in particular no bare universal
    // or element selectors. Custom CSS stays powerful by design, but the
    // renderer's own defaults must not.
    const selectors = [...BASE_LAYOUT_CSS.matchAll(/(^|\})\s*([^{}\s][^{}]*)\{/g)].map((match) =>
      match[2]!.trim(),
    );
    expect(selectors.length).toBeGreaterThan(0);
    for (const selector of selectors) {
      for (const part of selector.split(',')) {
        expect(part.trim().startsWith('.announceit-widget')).toBe(true);
      }
    }
    expect(BASE_LAYOUT_CSS).not.toMatch(/(^|\n)[^\S\n]*\*/);
  });

  it('scopes the generated custom-properties block to the widget root', () => {
    const css = buildEffectiveCss({ ...config, customCss: null });
    expect(css.startsWith('.announceit-widget {')).toBe(true);
  });

  it('drops token overrides that attempt CSS statement or block breakout', () => {
    const malicious = [
      'red; } body { display: none',
      '#fff } * { color: red',
      'red; @import "evil.css"',
      'red /* comment */ blue',
      'red\\34 blue',
      'red\x00blue',
      'red\nblue',
    ];
    for (const value of malicious) {
      expect(isSafeTokenValue(value)).toBe(false);
      const tokens = resolveTokens({ ...config, tokens: { backgroundColor: value } });
      expect(tokens.backgroundColor).toBe('#ffffff');
    }
    const css = buildEffectiveCss({
      ...config,
      tokens: { backgroundColor: 'red; } body { display: none' },
    });
    expect(css).toContain('--aw-bg: #ffffff;');
    expect(css).not.toContain('body { display');
  });

  it('drops token overrides with external-resource or script-protocol vectors', () => {
    const malicious = [
      'url(https://evil.example/x.css)',
      'URL(https://evil.example/x.css)',
      'image-set(url(evil) 1x)',
      'expression(alert(1))',
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'data:text/css,body{}',
      'vbscript:evil',
    ];
    for (const value of malicious) {
      expect(isSafeTokenValue(value)).toBe(false);
    }
  });

  it('preserves legitimate hex, font, and size token values', () => {
    const legitimate: Record<string, string> = {
      backgroundColor: '#123abc',
      textColor: 'rgb(27, 31, 36)',
      borderColor: 'transparent',
      fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
      fontSize: '15px',
      titleSize: '1.25rem',
      cornerRadius: '8px',
      itemSpacing: '12px',
      padding: '1em 2em',
    };
    const tokens = resolveTokens({ ...config, tokens: legitimate });
    for (const [key, value] of Object.entries(legitimate)) {
      expect(isSafeTokenValue(value)).toBe(true);
      expect(tokens[key]).toBe(value);
    }
    const css = buildEffectiveCss({ ...config, tokens: legitimate });
    expect(css).toContain('--aw-bg: #123abc;');
    expect(css).toContain("--aw-font: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;");
    expect(css).toContain('--aw-padding: 1em 2em;');
  });

  it('still renders every theme default token value', () => {
    for (const themeId of ['default', 'minimal', 'midnight', 'card']) {
      const tokens = resolveTokens({ ...config, themeId, tokens: {} });
      const css = buildEffectiveCss({ ...config, themeId, tokens: {} });
      for (const [key, value] of Object.entries(tokens)) {
        expect(isSafeTokenValue(value), `${themeId}.${key}`).toBe(true);
      }
      expect(css).toContain('--aw-font-size: 15px;');
    }
  });

  it('drops malformed non-string token overrides instead of letting them replace theme defaults', () => {
    const malformed = { backgroundColor: 0 } as unknown as Record<string, string>;
    expect(resolveTokens({ ...config, tokens: malformed }).backgroundColor).toBe('#ffffff');
  });

  it('builds token lookups on null-prototype objects immune to Object.prototype keys', () => {
    expect(Object.getPrototypeOf(CSS_VAR_BY_TOKEN)).toBeNull();
    expect(Object.getPrototypeOf(TOKEN_BY_CSS_VAR)).toBeNull();
    expect(CSS_VAR_BY_TOKEN['constructor']).toBeUndefined();
    expect(CSS_VAR_BY_TOKEN['toString']).toBeUndefined();
    expect(TOKEN_BY_CSS_VAR['constructor']).toBeUndefined();
    expect(CSS_VAR_BY_TOKEN['backgroundColor']).toBe('--aw-bg');
    expect(TOKEN_BY_CSS_VAR['--aw-bg']).toBe('backgroundColor');
  });

  it('coerces null and non-string announcement content instead of throwing', () => {
    const legacy = [
      { title: null, content: undefined },
      { title: 42, content: true },
    ] as unknown as readonly { title: string; content: string }[];
    expect(() => buildAnnouncementFeedMarkup(config, legacy)).not.toThrow();
    const markup = buildAnnouncementFeedMarkup(config, legacy);
    expect(markup).toContain('<h3></h3>');
    expect(markup).toContain('<h3>42</h3><p>true</p>');
  });

  it('renders no more than includeUpTo even when a caller passes extra entries', () => {
    const markup = buildAnnouncementFeedMarkup({ ...config, includeUpTo: 2 }, [
      { title: 'One', content: 'a' },
      { title: 'Two', content: 'b' },
      { title: 'Three', content: 'c' },
    ]);
    expect(markup).toContain('<h3>Two</h3>');
    expect(markup).not.toContain('<h3>Three</h3>');
    expect(markup).toContain('aria-setsize="2"');
  });

  it('renders one-at-a-time announcements with hidden successors, arrows, and dots', () => {
    const markup = buildAnnouncementFeedMarkup({ ...config, layout: 'one-at-a-time' }, [
      { title: 'One', content: 'a' },
      { title: 'Two', content: 'b' },
    ]);

    expect(markup).toContain('data-layout="one-at-a-time"');
    expect(markup).toContain('data-announceit-browsing="arrows-dots"');
    expect(markup).toContain('data-auto-rotate="false"');
    expect(markup).toContain('aria-label="Previous announcement"');
    expect(markup).toContain('aria-label="Next announcement"');
    expect(markup).toContain('aria-label="Show announcement 2 of 2"');
    expect(markup).toContain('aria-posinset="2" aria-setsize="2" hidden');
  });

  it('renders card rows as a keyboard-focusable native scroll region with button affordances', () => {
    const markup = buildAnnouncementFeedMarkup(
      { ...config, layout: 'card-row', includeUpTo: 5, visibleAtOnce: 2 },
      [
        { title: 'One', content: 'a' },
        { title: 'Two', content: 'b' },
        { title: 'Three', content: 'c' },
      ],
    );

    expect(markup).toContain('data-layout="card-row"');
    expect(markup).toContain('--aw-row-item-width:50%');
    expect(markup).toContain(
      'class="announceit-feed announceit-card-scroller" tabindex="0" role="group"',
    );
    expect(markup).toContain('aria-label="Scroll announcements backward"');
    expect(markup).toContain('aria-label="Scroll announcements forward"');
    expect(markup).toContain('class="announceit-card-inner"');
    const css = buildEffectiveCss({ ...config, layout: 'card-row' });
    expect(css).toContain('flex-direction: row');
    expect(css).toContain('padding: 0 var(--aw-gap) 0 0');
  });

  it('renders single-open FAQ and featured Blog layout metadata', () => {
    const faq = buildWidgetMarkup('faq', { ...config, layout: 'accordion-single' }, [
      { title: 'Question', content: 'Answer' },
    ]);
    expect(faq).toContain('data-layout="accordion-single"');
    expect(faq).toContain('data-announceit-accordion="single"');

    const blog = buildWidgetMarkup('blog', { ...config, layout: 'featured-list' }, [
      { title: 'First', content: 'Featured' },
      { title: 'Second', content: 'Later' },
    ]);
    expect(blog).toContain('data-layout="featured-list"');
    expect(blog).toContain('<details class="announceit-entry" open><summary>First</summary>');
    expect(blog).toContain('<details class="announceit-entry"><summary>Second</summary>');
  });

  it('keeps the shared browsing behavior source free of script-breakout text', () => {
    expect(WIDGET_BROWSING_SCRIPT).toContain('function announceitInitBrowsing');
    expect(WIDGET_BROWSING_SCRIPT.toLowerCase()).not.toContain('</script');
    expect(WIDGET_BROWSING_SCRIPT).toContain('prefers-reduced-motion');
  });
});
