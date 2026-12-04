import { describe, expect, it } from 'vitest';
import type { WidgetConfig } from '@announceit/types';
import { SAMPLE_ANNOUNCEMENTS, buildEffectiveCss, buildPreviewDocument } from './preview.js';

function makeConfig(overrides: Partial<WidgetConfig> = {}): WidgetConfig {
  return {
    themeId: 'default',
    tokens: {},
    customCss: null,
    maxItems: null,
    ...overrides,
  };
}

describe('preview renderer', () => {
  it('applies resolved theme defaults as css variables', () => {
    const css = buildEffectiveCss(makeConfig({ themeId: 'midnight' }));
    // Midnight's default background token resolves into the :root block.
    expect(css).toContain('--aw-bg: #14171c;');
  });

  it('layers token overrides over the theme defaults', () => {
    const css = buildEffectiveCss(makeConfig({ tokens: { backgroundColor: '#abc123' } }));
    expect(css).toContain('--aw-bg: #abc123;');
  });

  it('appends custom CSS after the base layout so it can override', () => {
    const css = buildEffectiveCss(makeConfig({ customCss: '.announceit-feed{gap:0}' }));
    expect(css.trim().endsWith('.announceit-feed{gap:0}')).toBe(true);
  });

  it('builds a document with the theme class and announcement content', () => {
    const doc = buildPreviewDocument(makeConfig({ themeId: 'card' }), SAMPLE_ANNOUNCEMENTS);
    expect(doc).toContain('announceit-theme-card');
    expect(doc).toContain('announceit-feed');
    expect(doc).toContain(SAMPLE_ANNOUNCEMENTS[0]!.title);
    expect(doc).toContain('<article>');
  });

  it('injects custom CSS into the document', () => {
    const doc = buildPreviewDocument(
      makeConfig({ customCss: '.banner{color:red}' }),
      SAMPLE_ANNOUNCEMENTS,
    );
    expect(doc).toContain('.banner{color:red}');
  });

  it('cannot let custom CSS terminate the preview style element', () => {
    const doc = buildPreviewDocument(
      makeConfig({ customCss: '</style><script>bad()</script>' }),
      [],
    );
    expect(doc).toContain('<\\/style><script>bad()</script>');
    expect(doc).not.toContain('</style><script>bad()</script>');
  });

  it('escapes announcement content to prevent markup injection', () => {
    const doc = buildPreviewDocument(makeConfig(), [
      { title: '<script>x</script>', content: 'a & b' },
    ]);
    expect(doc).toContain('&lt;script&gt;');
    expect(doc).toContain('a &amp; b');
    expect(doc).not.toContain('<script>x</script>');
  });

  it('falls back to the default theme for an unknown themeId', () => {
    const css = buildEffectiveCss(makeConfig({ themeId: 'does-not-exist' }));
    expect(css).toContain('--aw-bg: #ffffff;');
  });
});
