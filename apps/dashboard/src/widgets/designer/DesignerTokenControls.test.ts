import { describe, expect, it } from 'vitest';
import { normalizeColorInput, normalizeCssLength, parsePxLength } from './DesignerTokenControls.js';

describe('normalizeColorInput', () => {
  it.each([
    ['#a1b2c3', '#a1b2c3'],
    ['A1B2C3', '#a1b2c3'],
    ['#ABC', '#aabbcc'],
    ['abc', '#aabbcc'],
    ['transparent', 'transparent'],
    [' Transparent ', 'transparent'],
  ])('normalizes %j to %j', (raw, expected) => {
    expect(normalizeColorInput(raw)).toBe(expected);
  });

  it.each([[''], ['#'], ['#ab'], ['#abcd'], ['#ggg'], ['red'], ['rgb(1,2,3)'], ['  ']])(
    'rejects %j',
    (raw) => {
      expect(normalizeColorInput(raw)).toBeNull();
    },
  );
});

describe('parsePxLength', () => {
  it.each([
    ['12px', 12],
    [' 12px ', 12],
    ['-4px', -4],
    ['12.5px', 12.5],
    ['0PX', 0],
  ])('parses %j to %d', (raw, expected) => {
    expect(parsePxLength(raw)).toBe(expected);
  });

  it.each([[''], ['12'], ['12em'], ['12 px'], ['px'], ['abc']])('rejects %j', (raw) => {
    expect(parsePxLength(raw)).toBeNull();
  });
});

describe('normalizeCssLength', () => {
  it.each([
    ['12', '12px'],
    ['12.5', '12.5px'],
    ['-2', '-2px'],
    ['16px', '16px'],
    ['1rem', '1rem'],
    ['50%', '50%'],
  ])('normalizes %j to %j', (raw, expected) => {
    expect(normalizeCssLength(raw)).toBe(expected);
  });

  it.each([[''], ['   ']])('returns null for blank %j', (raw) => {
    expect(normalizeCssLength(raw)).toBeNull();
  });
});
