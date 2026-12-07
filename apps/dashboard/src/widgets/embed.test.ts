import { describe, expect, it } from 'vitest';
import { buildEmbedSnippet, widgetRuntimeOrigin } from './embed.js';

describe('embed snippet', () => {
  it('targets the runtime loader route and a keyed mount element as one exact paste block', () => {
    expect(buildEmbedSnippet('widget-123', 'https://widgets.example.com')).toBe(
      [
        '<!-- AnnounceIt widget -->',
        '<div data-announceit="widget-123"></div>',
        '<script src="https://widgets.example.com/embed/widget-123.js" async></script>',
      ].join('\n'),
    );
  });

  it('trims a trailing slash from the origin', () => {
    const snippet = buildEmbedSnippet('w1', 'https://widgets.example.com/');
    expect(snippet).toContain('https://widgets.example.com/embed/w1.js');
    expect(snippet).not.toContain('.com//embed');
  });

  it('falls back to a stable default origin', () => {
    expect(widgetRuntimeOrigin()).toMatch(/^https?:\/\//);
  });
});
