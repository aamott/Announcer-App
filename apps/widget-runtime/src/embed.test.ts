// @vitest-environment jsdom
// The project targets the WebWorker lib, but this test executes the embed
// loader against a jsdom host page — exactly the DOM environment the script
// ships into. TypeScript libs are program-wide, so this reference is what
// types `document`/`HTMLElement` below (and nothing in the worker runtime
// itself relies on DOM APIs regardless).
/// <reference lib="dom" />
/**
 * Behavioral contract tests for the embed loader: the generated script is
 * executed against a jsdom host page with a stubbed fetch, so these tests
 * cover the exact code that ships to customer sites rather than a parallel
 * reimplementation of its decision logic.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WidgetConfig } from '@announceit/types';
import {
  buildAnnouncementFeedMarkup,
  buildEffectiveCss,
  buildWidgetMarkup,
} from '@announceit/widget-renderer';
import { embedScript } from './embed.js';

const config: WidgetConfig = {
  themeId: 'default',
  tokens: {},
  customCss: null,
  maxItems: null,
  restrictedMessage: null,
};

const ANNOUNCEMENTS = [
  { id: 'a1', title: 'Hello', content: 'First <post>', sortOrder: 0 },
  { id: 'a2', title: 'Second', content: 'More & more', sortOrder: 1 },
];
const CACHE_KEY = 'announceit:first-paint:widget-1';

function contentPayload(announcements = ANNOUNCEMENTS) {
  return {
    widgetId: 'widget-1',
    config,
    announcements,
    rendered: {
      css: buildEffectiveCss(config),
      markup: buildAnnouncementFeedMarkup(config, announcements),
      state: announcements.length === 0 ? 'empty' : 'content',
    },
    cacheTtlSeconds: 30,
  };
}

function mountEl(): HTMLElement {
  document.body.innerHTML = '<div data-announceit="widget-1"></div>';
  return document.querySelector('[data-announceit="widget-1"]') as HTMLElement;
}

function runScript(): void {
  // eslint-disable-next-line sonarjs/code-eval -- intentionally executes the generated embed loader in jsdom
  new Function(embedScript('widget-1', 'https://widgets.test'))();
}

function stubFetchOnce(response: unknown, ok = true, expiresAt = Date.now() + 30_000): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok,
      status: ok ? 200 : 500,
      headers: new Headers({ 'AnnounceIt-Cache-Expires': String(expiresAt) }),
      json: async () => response,
    })),
  );
}

async function flush(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('embed loader execution', () => {
  it('announces a busy loading state and reserves space before fetch resolves', async () => {
    let resolveFetch!: (value: unknown) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise((resolve) => {
            resolveFetch = resolve;
          }),
      ),
    );
    const mount = mountEl();
    runScript();

    expect(mount.getAttribute('data-announceit-state')).toBe('loading');
    expect(mount.getAttribute('aria-busy')).toBe('true');
    expect(mount.style.minHeight).toBe('3rem');
    expect(mount.querySelector('[role="status"]')?.textContent).toContain('Loading widget');

    resolveFetch(Response.json(contentPayload()));
    await flush();
    // Reserved space is released once real content arrives (CLS contract).
    expect(mount.style.minHeight).toBe('');
    expect(mount.hasAttribute('data-announceit-original-min-height')).toBe(false);
    expect(mount.getAttribute('aria-busy')).toBe('false');
  });

  it('mounts the server-rendered CSS + markup contract verbatim', async () => {
    const { widgetId, rendered, cacheTtlSeconds } = contentPayload();
    stubFetchOnce({ widgetId, rendered, cacheTtlSeconds });
    const mount = mountEl();
    runScript();
    await flush();

    expect(fetch).toHaveBeenCalledExactlyOnceWith('https://widgets.test/widget/widget-1?v=2');
    expect(mount.getAttribute('data-announceit-state')).toBe('content');
    const style = mount.querySelector('style');
    expect(style?.textContent).toBe(buildEffectiveCss(config));
    const section = mount.querySelector('section.announceit-widget');
    expect(section?.outerHTML).toBe(buildAnnouncementFeedMarkup(config, ANNOUNCEMENTS));
    expect(section?.getAttribute('aria-busy')).toBe('false');
    expect(mount.querySelectorAll('article')).toHaveLength(2);
    // Server-escaped content stays escaped through host-page insertion.
    expect(section?.innerHTML).toContain('First &lt;post&gt;');
    expect(mount.querySelector('script')).toBeNull();
  });

  it('initializes arrows and dots for one-at-a-time browsing without another payload request', async () => {
    const carouselConfig = { ...config, layout: 'one-at-a-time', includeUpTo: 2, visibleAtOnce: 1 };
    const payload = {
      ...contentPayload(),
      config: carouselConfig,
      rendered: {
        css: buildEffectiveCss(carouselConfig),
        markup: buildAnnouncementFeedMarkup(carouselConfig, ANNOUNCEMENTS),
        state: 'content',
      },
    };
    stubFetchOnce(payload);
    const mount = mountEl();
    runScript();
    await flush();

    const articles = mount.querySelectorAll('article');
    expect(articles[0]?.hidden).toBe(false);
    expect(articles[1]?.hidden).toBe(true);

    (mount.querySelector('[aria-label="Next announcement"]') as HTMLButtonElement).click();
    expect(articles[0]?.hidden).toBe(true);
    expect(articles[1]?.hidden).toBe(false);
    expect(
      mount.querySelector('[aria-label="Show announcement 2 of 2"]')?.getAttribute('aria-current'),
    ).toBe('true');

    (mount.querySelector('[aria-label="Show announcement 1 of 2"]') as HTMLButtonElement).click();
    expect(articles[0]?.hidden).toBe(false);
    expect(articles[1]?.hidden).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('auto-rotates only when enabled, then pauses on hover and focus', async () => {
    const rotatingConfig = {
      ...config,
      layout: 'one-at-a-time',
      includeUpTo: 2,
      visibleAtOnce: 1,
      autoRotate: true,
      autoRotateSeconds: 2,
    };
    const payload = {
      ...contentPayload(),
      config: rotatingConfig,
      rendered: {
        css: buildEffectiveCss(rotatingConfig),
        markup: buildAnnouncementFeedMarkup(rotatingConfig, ANNOUNCEMENTS),
        state: 'content',
      },
    };
    vi.useFakeTimers();
    try {
      stubFetchOnce(payload);
      const mount = mountEl();
      runScript();
      await vi.advanceTimersByTimeAsync(0);

      const articles = mount.querySelectorAll('article');
      expect(articles[0]?.hidden).toBe(false);
      await vi.advanceTimersByTimeAsync(2_000);
      expect(articles[0]?.hidden).toBe(true);
      expect(articles[1]?.hidden).toBe(false);

      const browsing = mount.querySelector('[data-announceit-browsing]') as HTMLElement;
      browsing.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
      await vi.advanceTimersByTimeAsync(4_000);
      expect(articles[1]?.hidden).toBe(false);

      browsing.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
      browsing.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      await vi.advanceTimersByTimeAsync(4_000);
      expect(articles[1]?.hidden).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not auto-rotate when the visitor prefers reduced motion', async () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
    const rotatingConfig = {
      ...config,
      layout: 'one-at-a-time',
      autoRotate: true,
      autoRotateSeconds: 2,
    };
    const payload = {
      ...contentPayload(),
      config: rotatingConfig,
      rendered: {
        css: buildEffectiveCss(rotatingConfig),
        markup: buildAnnouncementFeedMarkup(rotatingConfig, ANNOUNCEMENTS),
        state: 'content',
      },
    };
    vi.useFakeTimers();
    try {
      stubFetchOnce(payload);
      const mount = mountEl();
      runScript();
      await vi.advanceTimersByTimeAsync(0);

      const articles = mount.querySelectorAll('article');
      await vi.advanceTimersByTimeAsync(6_000);
      expect(articles[0]?.hidden).toBe(false);
      expect(articles[1]?.hidden).toBe(true);
    } finally {
      vi.useRealTimers();
      Reflect.deleteProperty(window, 'matchMedia');
    }
  });

  it('enforces single-open FAQ accordion behavior in the host page', async () => {
    const faqConfig = { ...config, layout: 'accordion-single' };
    const payload = {
      ...contentPayload(),
      config: faqConfig,
      rendered: {
        css: buildEffectiveCss(faqConfig, 'faq'),
        markup: buildWidgetMarkup('faq', faqConfig, ANNOUNCEMENTS),
        state: 'content',
      },
    };
    stubFetchOnce(payload);
    const mount = mountEl();
    runScript();
    await flush();

    const details = mount.querySelectorAll('details');
    details[0]!.open = true;
    details[0]!.dispatchEvent(new Event('toggle'));
    details[1]!.open = true;
    details[1]!.dispatchEvent(new Event('toggle'));

    expect(details[0]?.open).toBe(false);
    expect(details[1]?.open).toBe(true);
  });

  it('renders the accessible empty state', async () => {
    stubFetchOnce(contentPayload([]));
    const mount = mountEl();
    runScript();
    await flush();

    expect(mount.getAttribute('data-announceit-state')).toBe('empty');
    expect(mount.querySelector('[role="status"]')?.textContent).toContain('No announcements yet.');
  });

  it('keeps an open post when a fresh response matches its cached markup', async () => {
    const data = {
      ...contentPayload(),
      rendered: {
        css: buildEffectiveCss(config, 'blog'),
        markup: buildWidgetMarkup('blog', config, ANNOUNCEMENTS),
        state: 'content',
      },
    };
    localStorage.setItem(CACHE_KEY, JSON.stringify({ exp: Date.now() + 30_000, data }));
    stubFetchOnce(data);
    const mount = mountEl();
    runScript();
    const post = mount.querySelector('details');
    post?.setAttribute('open', '');
    await flush();
    expect(mount.querySelector('details')).toBe(post);
    expect(post?.hasAttribute('open')).toBe(true);
  });

  it('shows a role=alert error when the first load fails', async () => {
    stubFetchOnce(null, false);
    const mount = mountEl();
    runScript();
    await flush();

    expect(mount.getAttribute('data-announceit-state')).toBe('error');
    expect(mount.getAttribute('aria-busy')).toBe('false');
    expect(mount.querySelector('[role="alert"]')?.textContent).toBe('Unable to load widget.');
  });

  it('keeps cached content visible when a later fetch fails', async () => {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ exp: Date.now() + 30_000, data: contentPayload() }),
    );
    stubFetchOnce(null, false);
    const mount = mountEl();
    runScript();
    await flush();

    expect(mount.getAttribute('data-announceit-state')).toBe('content');
    expect(mount.querySelector('[role="alert"]')).toBeNull();
    expect(mount.querySelectorAll('article')).toHaveLength(2);
  });

  it('ignores a cached entry whose expiry exceeds the maximum TTL', async () => {
    // A poisoned localStorage entry with a far-future exp must not render or
    // persist beyond the TTL a server could ever grant.
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ exp: Date.now() + 86_400_000, data: contentPayload() }),
    );
    stubFetchOnce(null, false);
    const mount = mountEl();
    runScript();
    await flush();

    expect(mount.querySelectorAll('article')).toHaveLength(0);
    expect(mount.getAttribute('data-announceit-state')).toBe('error');
  });

  it('disappears by default when restricted and honors opt-in owner copy', async () => {
    stubFetchOnce({ widgetId: 'widget-1', restricted: true, message: null });
    const mount = mountEl();
    runScript();
    await flush();

    expect(mount.getAttribute('data-announceit-state')).toBe('restricted');
    expect(mount.innerHTML).toBe('');

    localStorage.clear();
    stubFetchOnce({ widgetId: 'widget-1', restricted: true, message: 'Back soon.' });
    document.body.innerHTML = '<div data-announceit="widget-1"></div>';
    const second = document.querySelector('[data-announceit="widget-1"]') as HTMLElement;
    runScript();
    await flush();

    expect(second.getAttribute('data-announceit-state')).toBe('restricted');
    expect(second.querySelector('[role="status"]')?.textContent).toBe('Back soon.');
  });

  it('renders a generic notice for archived/deleted widgets without internal detail', async () => {
    stubFetchOnce({ widgetId: 'widget-1', unavailable: true, state: 'unavailable' });
    const mount = mountEl();
    runScript();
    await flush();

    expect(mount.getAttribute('data-announceit-state')).toBe('unavailable');
    expect(mount.getAttribute('aria-busy')).toBe('false');
    const notice = mount.querySelector('[role="status"]');
    expect(notice?.textContent).toBe('This content is currently unavailable.');
    // Nothing in the visitor output distinguishes archived from deleted.
    expect(mount.innerHTML).not.toMatch(/archived|deleted|draft|billing/i);
  });

  it('shows the approval warning without widget content on copied embeds', async () => {
    stubFetchOnce({ widgetId: 'widget-1', unavailable: true, state: 'unapproved-site' });
    const mount = mountEl();
    runScript();
    await flush();

    expect(mount.getAttribute('data-announceit-state')).toBe('unavailable');
    expect(mount.querySelector('[role="status"]')?.textContent).toContain(
      'Ask the widget owner to approve this website or remove the embed code',
    );
    expect(mount.querySelector('[role="feed"]')).toBeNull();
  });

  it('renders nothing yet for draft widgets (typed empty, not an error)', async () => {
    stubFetchOnce({ widgetId: 'widget-1', unavailable: true, state: 'empty' });
    const mount = mountEl();
    runScript();
    await flush();

    expect(mount.getAttribute('data-announceit-state')).toBe('empty');
    expect(mount.innerHTML).toBe('');
    expect(mount.querySelector('[role="alert"]')).toBeNull();
  });

  it.each([
    { unavailable: true, state: 'unavailable' },
    { unavailable: true, state: 'empty' },
    { restricted: true, message: 'Back soon.' },
  ])('evicts cached content after receiving %j', async (payload) => {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ exp: Date.now() + 30_000, data: contentPayload() }),
    );
    stubFetchOnce({ widgetId: 'widget-1', ...payload });
    mountEl();
    runScript();
    await flush();

    expect(localStorage.getItem(CACHE_KEY)).toBeNull();

    stubFetchOnce(null, false);
    const nextMount = mountEl();
    runScript();
    await flush();
    expect(nextMount.querySelector('article')).toBeNull();
  });

  it('does not cache malformed payloads that render as errors', async () => {
    stubFetchOnce({ widgetId: 'widget-1' });
    mountEl();
    runScript();
    await flush();

    expect(localStorage.getItem(CACHE_KEY)).toBeNull();
  });

  it('caches valid legacy announcements-array payloads', async () => {
    stubFetchOnce({
      widgetId: 'widget-1',
      config: { themeId: 'default' },
      announcements: [{ title: 'Legacy', content: 'body' }],
      cacheTtlSeconds: 30,
    });
    mountEl();
    runScript();
    await flush();

    const cached = localStorage.getItem(CACHE_KEY);
    expect(cached).not.toBeNull();
    expect(JSON.parse(cached ?? '{}')).toEqual(
      expect.objectContaining({ data: expect.objectContaining({ widgetId: 'widget-1' }) }),
    );
  });

  it('continues to cache normal active content for short-lived first paint', async () => {
    stubFetchOnce(contentPayload());
    mountEl();
    runScript();
    await flush();

    const cached = localStorage.getItem(CACHE_KEY);
    expect(cached).not.toBeNull();
    expect(JSON.parse(cached ?? '{}')).toEqual(
      expect.objectContaining({ data: expect.objectContaining({ widgetId: 'widget-1' }) }),
    );
  });

  it('keeps the original expiry when reusing an HTTP-cached response', async () => {
    let now = Date.now();
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const expiresAt = now + 30_000;
    const data = contentPayload();
    stubFetchOnce(data, true, expiresAt);
    mountEl();
    runScript();
    await flush();

    now += 29_000;
    mountEl();
    runScript();
    await flush();
    expect(JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}')).toEqual({ exp: expiresAt, data });

    now = expiresAt;
    stubFetchOnce(null, false);
    const mount = mountEl();
    runScript();
    await flush();
    expect(mount.getAttribute('data-announceit-state')).toBe('error');
  });

  it('warns diagnostically when the mount element is missing', () => {
    document.body.innerHTML = '<p>No mount here.</p>';
    stubFetchOnce(contentPayload());
    runScript();

    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining('[AnnounceIt] Mount not found for widget widget-1'),
    );
  });

  it('cannot break out of the style element even with a literal </style> in custom CSS', async () => {
    const evil = contentPayload();
    evil.rendered = {
      ...evil.rendered,
      css: `${buildEffectiveCss({ ...config, customCss: '</style><script>window.__owned=1</script>' })}`,
    };
    stubFetchOnce(evil);
    const mount = mountEl();
    runScript();
    await flush();

    expect(mount.querySelector('script')).toBeNull();
    expect((window as unknown as { __owned?: number }).__owned).toBeUndefined();
  });

  it('falls back to legacy announcements arrays without executing user HTML', async () => {
    stubFetchOnce({
      widgetId: 'widget-1',
      config: { themeId: 'default' },
      announcements: [{ title: '<img src=x onerror=alert(1)>', content: 'body' }],
      cacheTtlSeconds: 30,
    });
    const mount = mountEl();
    runScript();
    await flush();

    expect(mount.getAttribute('data-announceit-state')).toBe('content');
    expect(mount.querySelector('img')).toBeNull();
    expect(mount.querySelector('h3')?.textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('treats malformed payloads as errors rather than silent no-ops', async () => {
    stubFetchOnce({ widgetId: 'widget-1' });
    const mount = mountEl();
    runScript();
    await flush();

    expect(mount.getAttribute('data-announceit-state')).toBe('error');
    expect(mount.querySelector('[role="alert"]')).not.toBeNull();
  });
});
