import { describe, expect, it } from 'vitest';
import type { WidgetConfig } from '@announceit/types';
import { configsEqual, normalizeConfig } from './config.js';

const base: WidgetConfig = {
  themeId: 'default',
  tokens: { accentColor: '#3b5bdb' },
  customCss: null,
  maxItems: null,
  restrictedMessage: null,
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
    expect(
      configsEqual(base, { ...base, tokens: { accentColor: '#3b5bdb', textColor: '#111' } }),
    ).toBe(false);
  });

  it('detects changed custom CSS', () => {
    expect(configsEqual(base, { ...base, customCss: 'a{}' })).toBe(false);
  });

  it('detects a changed restricted-state message', () => {
    expect(configsEqual(base, { ...base, restrictedMessage: 'Temporarily unavailable.' })).toBe(
      false,
    );
  });

  it('treats equal maxItems as equal', () => {
    expect(configsEqual({ ...base, maxItems: 5 }, { ...base, maxItems: 5 })).toBe(true);
    expect(configsEqual({ ...base, maxItems: null }, { ...base, maxItems: null })).toBe(true);
  });

  it('detects a changed maxItems (null vs number)', () => {
    expect(configsEqual({ ...base, maxItems: null }, { ...base, maxItems: 5 })).toBe(false);
    expect(configsEqual({ ...base, maxItems: 5 }, { ...base, maxItems: null })).toBe(false);
  });

  it('detects a changed maxItems (different numbers)', () => {
    expect(configsEqual({ ...base, maxItems: 5 }, { ...base, maxItems: 10 })).toBe(false);
    expect(configsEqual({ ...base, maxItems: 10 }, { ...base, maxItems: 5 })).toBe(false);
  });
});

describe('normalizeConfig', () => {
  it('collapses empty custom CSS/HTML to null', () => {
    const result = normalizeConfig({ ...base, customCss: '   ' });
    expect(result.customCss).toBeNull();
  });

  it('trims and keeps non-empty custom CSS', () => {
    const result = normalizeConfig({ ...base, customCss: '  .a{}  ' });
    expect(result.customCss).toBe('.a{}');
  });

  it('normalizes blank restricted copy to the invisible default', () => {
    expect(normalizeConfig({ ...base, restrictedMessage: '   ' }).restrictedMessage).toBeNull();
    expect(
      normalizeConfig({ ...base, restrictedMessage: ' Please try later. ' }).restrictedMessage,
    ).toBe('Please try later.');
  });

  it('copies tokens into a fresh object (no aliasing)', () => {
    const tokens = { accentColor: '#fff' };
    const result = normalizeConfig({ ...base, tokens });
    expect(result.tokens).not.toBe(tokens);
    expect(result.tokens).toEqual(tokens);
  });

  it('preserves a null maxItems', () => {
    const result = normalizeConfig({ ...base, maxItems: null });
    expect(result.maxItems).toBeNull();
  });

  it('preserves a positive finite maxItems', () => {
    expect(normalizeConfig({ ...base, maxItems: 5 }).maxItems).toBe(5);
    expect(normalizeConfig({ ...base, maxItems: 3 }).maxItems).toBe(3);
  });

  it('normalizes a non-positive maxItems to null', () => {
    expect(normalizeConfig({ ...base, maxItems: 0 }).maxItems).toBeNull();
    expect(normalizeConfig({ ...base, maxItems: -3 }).maxItems).toBeNull();
  });

  it('normalizes NaN maxItems to null', () => {
    expect(normalizeConfig({ ...base, maxItems: NaN }).maxItems).toBeNull();
  });

  it('normalizes non-finite maxItems (Infinity) to null', () => {
    expect(normalizeConfig({ ...base, maxItems: Infinity }).maxItems).toBeNull();
  });

  it('floors a non-integer maxItems', () => {
    expect(normalizeConfig({ ...base, maxItems: 5.9 }).maxItems).toBe(5);
  });

  it('normalizes 0.5 to null (floors to 0 = unbounded)', () => {
    expect(normalizeConfig({ ...base, maxItems: 0.5 }).maxItems).toBeNull();
    expect(normalizeConfig({ ...base, maxItems: 0.9 }).maxItems).toBeNull();
  });

  it('normalizes very large numbers by clamping to MAX_SAFE_INTEGER', () => {
    expect(normalizeConfig({ ...base, maxItems: 1e30 }).maxItems).toBe(Number.MAX_SAFE_INTEGER);
    expect(normalizeConfig({ ...base, maxItems: Number.MAX_SAFE_INTEGER }).maxItems).toBe(
      Number.MAX_SAFE_INTEGER,
    );
  });
});
