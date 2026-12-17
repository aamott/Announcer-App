import { describe, expect, it } from 'vitest';
import type { WidgetConfig } from './models.js';
import {
  layoutSupportsAutoRotate,
  layoutUsesVisibleCount,
  normalizeLayout,
  normalizePlacement,
  resolveAutoRotateSeconds,
  resolveIncludeUpTo,
  resolveVisibleAtOnce,
  resolveWidgetPresentation,
} from './presentation.js';

function config(overrides: Partial<WidgetConfig> = {}): WidgetConfig {
  return {
    themeId: 'default',
    tokens: {},
    customCss: null,
    maxItems: null,
    ...overrides,
  };
}

describe('widget presentation normalization', () => {
  it('uses a valid includeUpTo before legacy maxItems', () => {
    expect(resolveIncludeUpTo(config({ includeUpTo: 7, maxItems: 3 }))).toBe(7);
  });

  it('migrates a valid legacy maxItems when includeUpTo is absent or invalid', () => {
    expect(resolveIncludeUpTo(config({ maxItems: 4.8 }))).toBe(4);
    expect(resolveIncludeUpTo(config({ includeUpTo: 0, maxItems: 4 }))).toBe(4);
  });

  it('defaults invalid counts and caps oversized includeUpTo at the payload guardrail', () => {
    expect(resolveIncludeUpTo(config({ includeUpTo: Number.NaN }))).toBe(15);
    expect(resolveIncludeUpTo(config({ includeUpTo: 100 }))).toBe(25);
  });

  it('uses type-aware layout defaults and ignores unknown layouts', () => {
    expect(normalizeLayout('announcement', 'card-row')).toBe('card-row');
    expect(normalizeLayout('announcement', 'body')).toBe('feed');
    expect(normalizeLayout('faq', undefined)).toBe('accordion-multi');
    expect(normalizePlacement('floating-corner')).toBe('inline');
  });

  it('uses layout defaults for visible count and clamps to includeUpTo', () => {
    expect(resolveVisibleAtOnce(config({ layout: 'card-row' }), 'announcement', 10)).toBe(3);
    expect(
      resolveVisibleAtOnce(config({ layout: 'card-row', visibleAtOnce: 12 }), 'announcement', 4),
    ).toBe(4);
    expect(
      resolveVisibleAtOnce(config({ layout: 'card-row', visibleAtOnce: 0.5 }), 'announcement', 10),
    ).toBe(3);
    expect(resolveVisibleAtOnce(config({ layout: 'feed' }), 'announcement', 4)).toBe(4);
    expect(layoutUsesVisibleCount('announcement', 'one-at-a-time')).toBe(true);
    expect(layoutUsesVisibleCount('announcement', 'card-row')).toBe(true);
    expect(layoutUsesVisibleCount('faq', 'accordion-multi')).toBe(false);
  });

  it('ignores stored visible counts for fixed-count layouts', () => {
    expect(
      resolveVisibleAtOnce(
        config({ layout: 'one-at-a-time', visibleAtOnce: 4 }),
        'announcement',
        10,
      ),
    ).toBe(1);
  });

  it('keeps auto-rotate opt-in, layout-aware, and cadence-bounded', () => {
    expect(layoutSupportsAutoRotate('announcement', 'card-row')).toBe(true);
    expect(layoutSupportsAutoRotate('faq', 'accordion-single')).toBe(false);
    expect(resolveAutoRotateSeconds(0)).toBe(6);
    expect(resolveAutoRotateSeconds(99)).toBe(30);
    expect(
      resolveWidgetPresentation(config({ layout: 'card-row', autoRotate: true }), 'announcement')
        .autoRotate,
    ).toBe(true);
    expect(
      resolveWidgetPresentation(config({ layout: 'feed', autoRotate: true }), 'announcement')
        .autoRotate,
    ).toBe(false);
  });
});
