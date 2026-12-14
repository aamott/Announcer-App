import { describe, expect, it } from 'vitest';
import { CALLOUT_LIMITS, EMPTY_CALLOUT, parseCalloutContent, safeCalloutUrl } from './callout.js';

describe('Callout content validation', () => {
  it('accepts and trims text with an optional blank link', () => {
    expect(
      parseCalloutContent({
        heading: '  Hello  ',
        body: '  Welcome  ',
        linkLabel: ' ',
        linkUrl: '',
      }),
    ).toEqual({ heading: 'Hello', body: 'Welcome', linkLabel: '', linkUrl: '' });
    expect(parseCalloutContent(EMPTY_CALLOUT)).toEqual(EMPTY_CALLOUT);
  });

  it.each([null, undefined, 'text', 12, []])('rejects non-object content: %s', (input) => {
    expect(parseCalloutContent(input)).toBeNull();
  });

  it.each([
    { heading: 1 },
    { body: null },
    { linkLabel: false },
    { linkUrl: 42 },
    { heading: 'x'.repeat(CALLOUT_LIMITS.heading + 1) },
    { body: 'x'.repeat(CALLOUT_LIMITS.body + 1) },
    { linkLabel: 'x'.repeat(CALLOUT_LIMITS.linkLabel + 1) },
    { linkUrl: `https://example.test/${'x'.repeat(CALLOUT_LIMITS.linkUrl)}` },
    { body: 'hidden\0text' },
  ])('rejects malformed or over-limit fields: %o', (override) => {
    expect(parseCalloutContent({ ...EMPTY_CALLOUT, ...override })).toBeNull();
  });

  it('requires a link label and URL to be present together', () => {
    expect(parseCalloutContent({ ...EMPTY_CALLOUT, linkLabel: 'Read more' })).toBeNull();
    expect(parseCalloutContent({ ...EMPTY_CALLOUT, linkUrl: 'https://example.test' })).toBeNull();
  });

  it.each(['https://example.test/path', 'http://example.test/path'])(
    'accepts safe URL %s',
    (url) => {
      expect(safeCalloutUrl(url)).toBe(url);
      expect(
        parseCalloutContent({
          ...EMPTY_CALLOUT,
          linkLabel: 'Open',
          linkUrl: url,
        })?.linkUrl,
      ).toBe(url);
    },
  );

  it.each([
    'javascript:alert(1)',
    'data:text/html,evil',
    'ftp://example.test/file',
    'https://user:pass@example.test/',
    'https://',
  ])('blocks unsafe URL %s', (url) => {
    expect(safeCalloutUrl(url)).toBeNull();
    expect(
      parseCalloutContent({
        ...EMPTY_CALLOUT,
        linkLabel: 'Open',
        linkUrl: url,
      }),
    ).toBeNull();
  });
});
