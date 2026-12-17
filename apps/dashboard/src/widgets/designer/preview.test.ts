import { describe, expect, it } from 'vitest';
import type { WidgetConfig } from '@announceit/types';
import { buildAnnouncementFeedMarkup } from '@announceit/widget-renderer';
import {
  buildEffectiveCss,
  buildPreviewDocument,
  buildRestrictedPreviewDocument,
  selectPreviewAnnouncements,
  type PreviewAnnouncement,
} from './preview.js';

/** Static sample announcements used as a fixture for preview rendering tests. */
const SAMPLE_ANNOUNCEMENTS: readonly PreviewAnnouncement[] = [
  {
    title: 'New: scheduled exports',
    content: 'You can now export your analytics as CSV on a recurring schedule.',
  },
  {
    title: 'Improved load times',
    content: 'The embedded widget now renders up to 40% faster on first paint.',
  },
  {
    title: 'Welcome to AnnounceIt',
    content: 'This is a live preview. Edit the design on the right to see changes instantly.',
  },
];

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
    expect(doc).not.toContain('announceitInitBrowsing(document)');
    expect(doc).toContain('announceit-feed');
    expect(doc).toContain(SAMPLE_ANNOUNCEMENTS[0]!.title);
    expect(doc).toContain(
      '<article class="announceit-feed-item" aria-posinset="1" aria-setsize="3">',
    );
  });

  it('injects custom CSS into the document', () => {
    const doc = buildPreviewDocument(
      makeConfig({ customCss: '.banner{color:red}' }),
      SAMPLE_ANNOUNCEMENTS,
    );
    expect(doc).toContain('.banner{color:red}');
  });

  it('uses the runtime CSS sanitizer so preview iframes cannot load external custom-CSS resources', () => {
    const doc = buildPreviewDocument(
      makeConfig({
        customCss:
          '@import url("https://evil.example/x.css"); .banner{background:image-set("https://evil.example/pixel" 1x);color:red}',
      }),
      SAMPLE_ANNOUNCEMENTS,
    );

    expect(doc).not.toContain('https://evil.example');
    expect(doc).not.toContain('@import');
    expect(doc).toContain('color:red');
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

  it('embeds exactly the canonical runtime CSS + markup for the same config/content', () => {
    // Parity contract with the live runtime: the payload served by the worker
    // is `buildEffectiveCss(config)` + `buildAnnouncementFeedMarkup(config, ...)`
    // for the same inputs. The only permitted preview delta is the documented
    // `</style` escaping required to embed the CSS inside a srcdoc document.
    const config = makeConfig({
      themeId: 'card',
      tokens: { accentColor: '#123abc' },
      customCss: '.owner-rule{color:red}',
    });
    const doc = buildPreviewDocument(config, SAMPLE_ANNOUNCEMENTS);

    expect(doc).toContain(buildEffectiveCss(config).replace(/<\/style/gi, '<\\/style'));
    expect(doc).toContain(
      buildAnnouncementFeedMarkup(config, SAMPLE_ANNOUNCEMENTS, {
        feedLabel: 'Preview announcements',
        emptyMessage: 'No published announcements yet.',
      }),
    );
  });

  it('injects hover/selected highlight styles and applies the inspected part when inspecting', () => {
    const doc = buildPreviewDocument(makeConfig(), SAMPLE_ANNOUNCEMENTS, 'announcement', {
      inspectionOrigin: 'https://dash.example.com',
      inspectedPart: 'heading',
    });
    expect(doc).toContain('data-announceit-inspection');
    expect(doc).toContain('[data-announceit-hovered]:not([data-announceit-inspected])');
    expect(doc).toContain('outline: 2px dashed #3b5bdb');
    expect(doc).toContain('outline: 2px solid #3b5bdb');
    expect(doc).toContain('data-announceit-hovered');
    expect(doc).toContain('highlightPart("heading")');
    expect(doc).toContain('https://dash.example.com');
  });

  it('omits inspection script and highlight styles without an inspection origin', () => {
    const doc = buildPreviewDocument(makeConfig(), SAMPLE_ANNOUNCEMENTS);
    expect(doc).not.toContain('data-announceit-hovered');
    expect(doc).not.toContain('data-announceit-inspected');
    expect(doc).not.toContain('announceit:preview-inspection');
  });

  it('renders a machine-readable empty state when there is no published content', () => {
    const doc = buildPreviewDocument(makeConfig(), []);
    expect(doc).toContain('data-announceit-state="empty"');
    expect(doc).toContain('No published announcements yet.');
  });

  it('renders nothing for a blank restricted message', () => {
    const doc = buildRestrictedPreviewDocument('   ');
    expect(doc).not.toContain('<p');
    expect(doc).not.toContain('announceit-feed');
    // restricted doc no behavior
    expect(doc).not.toContain('announceitInitBrowsing');
  });

  it('renders restricted copy as escaped neutral status text without widget CSS', () => {
    const doc = buildRestrictedPreviewDocument('  <strong>Back soon</strong> & thanks  ');
    expect(doc).toContain('class="announceit-message announceit-message--restricted"');
    expect(doc).toContain('role="status"');
    expect(doc).toContain('&lt;strong&gt;Back soon&lt;/strong&gt; &amp; thanks');
    expect(doc).not.toContain('<strong>Back soon</strong>');
    expect(doc).not.toContain('announceit-theme');
  });
});

describe('selectPreviewAnnouncements', () => {
  const at = '2026-12-10T12:00:00.000Z';
  const now = Date.parse(at);
  const unscheduled = { startsAt: null, endsAt: null };
  const ordered = [
    {
      ...unscheduled,
      title: 'Future',
      content: 'not yet',
      published: true,
      startsAt: '2026-12-11T12:00:00.000Z',
    },
    { ...unscheduled, title: 'Ended', content: 'already ended', published: true, endsAt: at },
    { ...unscheduled, title: 'First', content: 'one', published: true, startsAt: at },
    { ...unscheduled, title: 'Draft', content: 'not live', published: false },
    { ...unscheduled, title: 'Second', content: 'two', published: true },
    { ...unscheduled, title: 'Third', content: 'three', published: true },
  ];

  it('keeps the runtime order and only shows published rows inside their serving window', () => {
    expect(selectPreviewAnnouncements(ordered, { maxItems: null }, now)).toEqual([
      { title: 'First', content: 'one' },
      { title: 'Second', content: 'two' },
      { title: 'Third', content: 'three' },
    ]);
  });

  it('applies the saved maxItems cap after filtering', () => {
    expect(selectPreviewAnnouncements(ordered, { includeUpTo: 2, maxItems: null }, now)).toEqual([
      { title: 'First', content: 'one' },
      { title: 'Second', content: 'two' },
    ]);
  });

  it('defaults invalid caps and floors fractional values', () => {
    const feed = Array.from({ length: 30 }, (_, index) => ({
      ...unscheduled,
      title: `Item ${index}`,
      content: `Item ${index}`,
      published: true,
    }));
    expect(selectPreviewAnnouncements(feed, { maxItems: null }, now)).toHaveLength(15);
    for (const cap of [null, Number.POSITIVE_INFINITY, Number.NaN, 0, -2, 0.5]) {
      expect(
        selectPreviewAnnouncements(feed, { includeUpTo: cap, maxItems: null }, now),
      ).toHaveLength(15);
    }
    expect(
      selectPreviewAnnouncements(feed, { includeUpTo: 4.9, maxItems: null }, now),
    ).toHaveLength(4);
    expect(
      selectPreviewAnnouncements(feed, { includeUpTo: 100, maxItems: null }, now),
    ).toHaveLength(25);
  });
});
