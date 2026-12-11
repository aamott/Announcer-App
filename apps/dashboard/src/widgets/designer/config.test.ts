import { describe, expect, it } from 'vitest';
import { normalizeMaxItems, type WidgetConfig } from '@announceit/types';
import { getDesignPatch } from './config.js';

const base: WidgetConfig = {
  themeId: 'default',
  tokens: { accentColor: '#3b5bdb' },
  customCss: null,
  maxItems: null,
  restrictedMessage: null,
};

describe('getDesignPatch', () => {
  it('ignores identical tokens and settings-owned fields', () => {
    expect(
      getDesignPatch(base, {
        ...base,
        tokens: { ...base.tokens },
        maxItems: 5,
        restrictedMessage: 'Paused',
      }),
    ).toEqual({});
  });

  it('includes a changed theme and token values or keys', () => {
    for (const tokens of [{ accentColor: '#000000' }, { ...base.tokens, textColor: '#111' }, {}]) {
      const patch = getDesignPatch(base, { ...base, themeId: 'midnight', tokens });
      expect(patch).toEqual({ themeId: 'midnight', tokens });
      expect(patch.tokens).not.toBe(tokens);
    }
  });

  it('trims changed CSS and represents clearing it as null', () => {
    const withCss = { ...base, customCss: '  .a{}  ' };
    expect(getDesignPatch(base, withCss)).toEqual({ customCss: '.a{}' });
    expect(getDesignPatch(withCss, { ...base, customCss: '   ' })).toEqual({ customCss: null });
    expect(getDesignPatch(withCss, { ...base, customCss: '.a{}' })).toEqual({});
  });
});

describe('normalizeMaxItems', () => {
  it('preserves a null maxItems', () => {
    expect(normalizeMaxItems(null)).toBeNull();
  });

  it('preserves a positive finite maxItems', () => {
    expect(normalizeMaxItems(5)).toBe(5);
    expect(normalizeMaxItems(3)).toBe(3);
  });

  it('normalizes a non-positive maxItems to null', () => {
    expect(normalizeMaxItems(0)).toBeNull();
    expect(normalizeMaxItems(-3)).toBeNull();
  });

  it('normalizes NaN maxItems to null', () => {
    expect(normalizeMaxItems(NaN)).toBeNull();
  });

  it('normalizes non-finite maxItems (Infinity) to null', () => {
    expect(normalizeMaxItems(Infinity)).toBeNull();
  });

  it('floors a non-integer maxItems', () => {
    expect(normalizeMaxItems(5.9)).toBe(5);
  });

  it('normalizes 0.5 to null (floors to 0 = unbounded)', () => {
    expect(normalizeMaxItems(0.5)).toBeNull();
    expect(normalizeMaxItems(0.9)).toBeNull();
  });

  it('normalizes very large numbers by clamping to MAX_SAFE_INTEGER', () => {
    expect(normalizeMaxItems(1e30)).toBe(Number.MAX_SAFE_INTEGER);
    expect(normalizeMaxItems(Number.MAX_SAFE_INTEGER)).toBe(Number.MAX_SAFE_INTEGER);
  });
});
