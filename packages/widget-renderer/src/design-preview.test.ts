import { describe, expect, it } from 'vitest';
import { buildRenderedWidget } from './index.js';
import {
  buildStandalonePreview,
  createWidgetDesignPreview,
  parseWidgetDesignPreview,
  previewJson,
  reviewWidgetDesignPreview,
} from './design-preview.js';

const widgetId = 'd15ea5ed-0000-4000-a000-000000000001';
const config = {
  themeId: 'midnight',
  tokens: { accentColor: 'tomato' },
  customCss: '/* source */ .announceit-widget { outline: 1px solid currentColor; }',
  maxItems: 3,
  layout: 'one-at-a-time',
  allowedDomains: ['example.com'],
};
const entries = [{ title: 'Title </script>', content: 'Body' }];
const callout = {
  heading: 'Title',
  body: 'Body',
  linkLabel: 'Open',
  linkUrl: 'https://example.com/',
};

describe('design preview snapshot', () => {
  it.each(['announcement', 'blog', 'faq', 'callout'] as const)(
    'renders %s like the runtime for the same content and saved design',
    async (type) => {
      const current = { ...config, callout };
      const publicEntries = type === 'callout' ? [] : entries;
      const exported = await createWidgetDesignPreview(widgetId, type, current, {
        config: current,
        entries: publicEntries,
      });
      const preview = parseWidgetDesignPreview(previewJson(exported));
      expect(preview.config).not.toHaveProperty('allowedDomains');
      expect(buildRenderedWidget(type, preview.config, preview.entries)).toEqual(
        buildRenderedWidget(type, current, publicEntries),
      );
      expect(buildStandalonePreview(preview, '/* preview script */')).not.toContain(
        'Title </script>',
      );
    },
  );

  it('imports only style changes after checking the widget, version, saved state, and layout', async () => {
    const saved = await createWidgetDesignPreview(widgetId, 'announcement', config);
    const edited = parseWidgetDesignPreview(
      previewJson({
        ...saved,
        config: {
          ...saved.config,
          tokens: { accentColor: 'purple' },
          customCss: 'p { color: purple; }',
        },
      }),
    );
    const review = (current = config) =>
      reviewWidgetDesignPreview(edited, widgetId, 'announcement', current);
    await expect(review({ ...config, allowedDomains: ['new.example.com'] })).resolves.toEqual({
      tokens: { accentColor: 'purple' },
      customCss: 'p { color: purple; }',
    });
    await expect(review({ ...config, themeId: 'minimal' })).rejects.toThrow('saved design changed');
    await expect(reviewWidgetDesignPreview(edited, widgetId, 'blog', config)).rejects.toThrow(
      'different widget',
    );
    await expect(
      reviewWidgetDesignPreview(
        {
          ...edited,
          config: { ...edited.config, includeUpTo: 19 },
        },
        widgetId,
        'announcement',
        config,
      ),
    ).rejects.toThrow('Update theme and layout');
    expect(() => parseWidgetDesignPreview(previewJson({ ...edited, version: 0 }))).toThrow(
      'renderer changed',
    );
  });

  it('rejects malformed files and bounds the amount of content that can be rendered', async () => {
    const saved = await createWidgetDesignPreview(widgetId, 'callout', config);
    expect(saved.config.callout?.linkLabel).toBe('Learn more');
    for (const [input, message] of [
      ['', 'JSON'],
      ['[]', 'valid AnnounceIt preview file'],
      [previewJson({ ...saved, widgetType: 'fake' }), 'unknown widget type'],
      [previewJson({ ...saved, widgetId: 'bogus' }), 'invalid widget ID'],
      [
        previewJson({ ...saved, entries: Array.from({ length: 26 }, () => entries[0]) }),
        'invalid feed',
      ],
      [
        previewJson({ ...saved, config: { ...saved.config, customCss: 'a'.repeat(8001) } }),
        'oversized value',
      ],
      ['x'.repeat(256 * 1024 + 1), 'file is too large'],
    ] as const) {
      expect(() => parseWidgetDesignPreview(input)).toThrow(message);
    }
  });
});
