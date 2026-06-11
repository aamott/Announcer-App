import { describe, expect, it } from 'vitest';
import type { WidgetConfig } from '@announceit/types';
import { configsEqual, normalizeConfig } from './config.js';

const base: WidgetConfig = {
  themeId: 'default',
  tokens: { accentColor: '#3b5bdb' },
  customCss: null,
  customHtml: null,
};

describe('configsEqual', () => {
  it('treats structurally equal configs as equal', () => {
    expect(configsEqual(base, { ...base, tokens: { accentColor: '#3b5bdb' } })).toBe(true);
  });

  it('detects a changed theme', () => {
    expect(configsEqual(base, { ...base, themeId: 'midnight' })).toBe(false);
  });

  it('detects a changed token value', () => {
    expect(configsEqual(base, { ...base, tokens: { accentColor: '#000000' } })).toBe(false);
  });

  it('detects an added token key', () => {
    expect(configsEqual(base, { ...base, tokens: { accentColor: '#3b5bdb', textColor: '#111' } })).toBe(
      false,
    );
  });

  it('detects changed custom CSS', () => {
    expect(configsEqual(base, { ...base, customCss: 'a{}' })).toBe(false);
  });
});

describe('normalizeConfig', () => {
  it('collapses empty custom CSS/HTML to null', () => {
    const result = normalizeConfig({ ...base, customCss: '   ', customHtml: '' });
    expect(result.customCss).toBeNull();
    expect(result.customHtml).toBeNull();
  });

  it('trims and keeps non-empty custom CSS', () => {
    const result = normalizeConfig({ ...base, customCss: '  .a{}  ' });
    expect(result.customCss).toBe('.a{}');
  });

  it('copies tokens into a fresh object (no aliasing)', () => {
    const tokens = { accentColor: '#fff' };
    const result = normalizeConfig({ ...base, tokens });
    expect(result.tokens).not.toBe(tokens);
    expect(result.tokens).toEqual(tokens);
  });
});
