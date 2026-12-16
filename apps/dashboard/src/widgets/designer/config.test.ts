import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAX_ITEMS,
  MAX_MAX_ITEMS,
  normalizeMaxItems,
  type WidgetConfig,
} from '@announceit/types';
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

  it('includes designer-owned presentation fields only when they change', () => {
    const draft = {
      ...base,
      layout: 'one-at-a-time',
      includeUpTo: 5,
      visibleAtOnce: 1,
      autoRotate: true,
      autoRotateSeconds: 8,
    };
    expect(getDesignPatch(base, draft)).toEqual({
      layout: 'one-at-a-time',
      includeUpTo: 5,
      visibleAtOnce: 1,
      autoRotate: true,
      autoRotateSeconds: 8,
    });
    expect(getDesignPatch(draft, { ...draft })).toEqual({});
  });

  it('trims changed CSS and represents clearing it as null', () => {
    const withCss = { ...base, customCss: '  .a{}  ' };
    expect(getDesignPatch(base, withCss)).toEqual({ customCss: '.a{}' });
    expect(getDesignPatch(withCss, { ...base, customCss: '   ' })).toEqual({ customCss: null });
    expect(getDesignPatch(withCss, { ...base, customCss: '.a{}' })).toEqual({});
  });
});

describe('normalizeMaxItems', () => {
  it('uses the default for missing and null legacy values', () => {
    expect(normalizeMaxItems(null)).toBe(DEFAULT_MAX_ITEMS);
    expect(normalizeMaxItems(undefined)).toBe(DEFAULT_MAX_ITEMS);
  });

  it('preserves a positive finite maxItems', () => {
    expect(normalizeMaxItems(5)).toBe(5);
    expect(normalizeMaxItems(3)).toBe(3);
  });

  it('uses the default for non-positive and non-finite values', () => {
    expect(normalizeMaxItems(0)).toBe(DEFAULT_MAX_ITEMS);
    expect(normalizeMaxItems(-3)).toBe(DEFAULT_MAX_ITEMS);
    expect(normalizeMaxItems(NaN)).toBe(DEFAULT_MAX_ITEMS);
    expect(normalizeMaxItems(Infinity)).toBe(DEFAULT_MAX_ITEMS);
  });

  it('floors fractional values before applying the cap', () => {
    expect(normalizeMaxItems(5.9)).toBe(5);
    expect(normalizeMaxItems(0.9)).toBe(DEFAULT_MAX_ITEMS);
  });

  it('clamps values above the supported maximum', () => {
    expect(normalizeMaxItems(MAX_MAX_ITEMS + 1)).toBe(MAX_MAX_ITEMS);
    expect(normalizeMaxItems(1e30)).toBe(MAX_MAX_ITEMS);
  });
});
