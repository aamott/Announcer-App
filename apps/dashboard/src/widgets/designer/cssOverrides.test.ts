import { describe, expect, it } from 'vitest';
import { cssBlocks, editCssOverride } from './cssOverrides.js';

describe('CSS override navigation', () => {
  it('finds an edited rule regardless of declaration text or selector spacing', () => {
    const rule = '.announceit-widget > h3 { color: blue; }';
    const source = '/* saved style */\n.announceit-widget>h3 { color: red !important; }';
    expect(editCssOverride(source, '.announceit-widget > h3', rule)).toEqual({
      source,
      offset: source.indexOf('.announceit-widget'),
    });
  });

  it('only matches the same rule context and uses the last existing duplicate', () => {
    const rule = '.announceit-widget { color: blue; }';
    const source = `@media (min-width: 600px) { ${rule} }\n${rule}\n${rule}`;
    expect(editCssOverride(source, '.announceit-widget', rule).offset).toBe(
      source.lastIndexOf(rule),
    );
    expect(editCssOverride(source, '@media (min-width: 600px)', source).offset).toBe(0);
    const nested = `@media (min-width: 600px) { ${rule} }`;
    const edit = editCssOverride(nested, '.announceit-widget', rule);
    expect(edit.source).toBe(`${nested}\n\n${rule}\n`);
    expect(editCssOverride(edit.source, '.announceit-widget', rule)).toEqual(edit);
  });

  it('skips statements, comments and braces inside selector strings and values', () => {
    const source =
      '@charset "utf-8"; /* { */\n.widget[data-label="}"] { content: "{"; }\n/* closing */';
    const [block] = cssBlocks(source);
    expect(block?.prelude).toBe('.widget[data-label="}"]');
    expect(source.slice(block?.offset, block?.end)).toBe(
      '.widget[data-label="}"] { content: "{"; }',
    );
  });
});
