import { describe, expect, it } from 'vitest';
import { SETUP_PLATFORMS, getSetupPlatform } from './guidedSetupPlatforms.js';

describe('guided setup platform instructions', () => {
  it('covers all required platforms in picker order', () => {
    expect(SETUP_PLATFORMS.map((platform) => platform.id)).toEqual([
      'wordpress',
      'squarespace',
      'wix',
      'webflow',
      'shopify',
      'html',
      'other',
    ]);
  });

  it.each(SETUP_PLATFORMS.map((platform) => [platform.id, platform] as const))(
    '%s has numbered concrete steps with exactly one embed paste step',
    (_id, platform) => {
      expect(platform.steps.length).toBeGreaterThanOrEqual(4);
      expect(platform.steps.filter((step) => step.pasteEmbed)).toHaveLength(1);
      const pasteIndex = platform.steps.findIndex((step) => step.pasteEmbed);
      expect(pasteIndex).toBeGreaterThan(0);
      expect(pasteIndex).toBeLessThan(platform.steps.length - 1);
      for (const step of platform.steps) {
        expect(step.title.length).toBeGreaterThan(8);
        expect(step.body.length).toBeGreaterThan(30);
      }
    },
  );

  it('uses platform-specific paste surfaces in the exact copy', () => {
    expect(
      getSetupPlatform('wordpress').steps.some((step) => step.title.includes('Custom HTML')),
    ).toBe(true);
    expect(
      getSetupPlatform('squarespace').steps.some((step) => step.title.includes('Code block')),
    ).toBe(true);
    expect(getSetupPlatform('wix').steps.some((step) => step.title.includes('code field'))).toBe(
      true,
    );
    expect(
      getSetupPlatform('webflow').steps.some((step) =>
        step.title.includes('HTML Embed Code Editor'),
      ),
    ).toBe(true);
    expect(
      getSetupPlatform('shopify').steps.some((step) => step.title.includes('Custom liquid')),
    ).toBe(true);
    expect(getSetupPlatform('html').steps.some((step) => step.title.includes('HTML source'))).toBe(
      true,
    );
    expect(
      getSetupPlatform('other').steps.some((step) => step.title.includes('HTML or embed field')),
    ).toBe(true);
  });
});
