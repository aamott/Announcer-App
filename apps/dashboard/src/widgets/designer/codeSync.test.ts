import { describe, expect, it } from 'vitest';
import {
  TOKENS_END,
  TOKENS_START,
  composeCss,
  decomposeCss,
  isManagedCssVar,
  managedTokenOffset,
  replaceManagedTokens,
} from './codeSync.js';

describe('codeSync — config <-> code', () => {
  it('composes a managed token block plus custom CSS', () => {
    const css = composeCss(
      { backgroundColor: '#ffffff', accentColor: '#ff0000' },
      '.announceit-feed { gap: 4px; }',
    );
    expect(css).toContain(TOKENS_START);
    expect(css).toContain(TOKENS_END);
    expect(css).toContain('--aw-bg: #ffffff;');
    expect(css).toContain('--aw-accent: #ff0000;');
    // Custom CSS lands after the managed block.
    expect(css.indexOf('.announceit-feed')).toBeGreaterThan(css.indexOf(TOKENS_END));
  });

  it('emits an empty managed block when there are no overrides', () => {
    const css = composeCss({}, null);
    expect(css).toContain(TOKENS_START);
    expect(css).not.toContain(':root {');
    expect(css).not.toContain('--aw-');
  });

  it('round-trips overrides + custom CSS losslessly (decompose ∘ compose)', () => {
    const tokens = { backgroundColor: '#101010', fontSize: '14px' };
    const customCss = '.announceit-feed article { box-shadow: none; }';
    const result = decomposeCss(composeCss(tokens, customCss));
    expect(result.tokens).toEqual(tokens);
    expect(result.customCss).toBe(customCss);
  });

  it('reflects a token edit in the generated code (Design -> Code)', () => {
    const before = composeCss({ accentColor: '#111111' }, null);
    const after = composeCss({ accentColor: '#222222' }, null);
    expect(before).toContain('--aw-accent: #111111;');
    expect(after).toContain('--aw-accent: #222222;');
  });

  it('parses an edited managed block back into tokens (Code -> Design)', () => {
    const edited = `${TOKENS_START}\n:root {\n  --aw-bg: #abcdef;\n}\n${TOKENS_END}\n`;
    const { tokens, customCss } = decomposeCss(edited);
    expect(tokens).toEqual({ backgroundColor: '#abcdef' });
    expect(customCss).toBeNull();
  });

  it('ignores unknown css variables when parsing', () => {
    const edited = `${TOKENS_START}\n:root {\n  --aw-bg: #fff;\n  --not-a-token: 9px;\n}\n${TOKENS_END}`;
    const { tokens } = decomposeCss(edited);
    expect(tokens).toEqual({ backgroundColor: '#fff' });
  });

  it('treats CSS without sentinels as entirely custom (lossless fallback)', () => {
    const raw = '.announceit-feed { color: red; }';
    const { tokens, customCss } = decomposeCss(raw);
    expect(tokens).toEqual({});
    expect(customCss).toBe(raw);
  });

  it('recovers custom CSS that appears after the managed block', () => {
    const code = composeCss({ textColor: '#000000' }, 'article { padding: 0; }');
    const { tokens, customCss } = decomposeCss(code);
    expect(tokens).toEqual({ textColor: '#000000' });
    expect(customCss).toBe('article { padding: 0; }');
  });

  it('identifies managed css variables', () => {
    expect(isManagedCssVar('--aw-bg')).toBe(true);
    expect(isManagedCssVar('--made-up')).toBe(false);
  });

  it('locates the managed declaration and ignores matching variables in authored CSS', () => {
    const custom = '.announceit-widget { --aw-accent: red; }';
    const code = composeCss({ accentColor: 'blue' }, custom);
    expect(code.slice(managedTokenOffset(code, 'accentColor'))).toMatch(/^--aw-accent: blue;/);
    expect(managedTokenOffset(composeCss({}, custom), 'accentColor')).toBe(0);
    expect(managedTokenOffset(custom, 'accentColor')).toBe(0);
    expect(managedTokenOffset(code, 'unknown')).toBe(0);
  });

  it('replaces managed tokens without rearranging CSS on either side', () => {
    const before = '/* authored first */\n\n';
    const after = '  .announceit-widget { color: purple; }\n\n';
    const oldBlock = composeCss({ textColor: 'red' }, null);
    const newBlock = composeCss({ textColor: 'blue' }, null);
    expect(replaceManagedTokens(before + oldBlock + after, { textColor: 'blue' })).toBe(
      before + newBlock + after,
    );
    expect(replaceManagedTokens(after, { textColor: 'blue' })).toBe(newBlock + '\n' + after);
    expect(replaceManagedTokens('', {})).toBe(composeCss({}, null));
  });
});
