/**
 * Pure {@link WidgetConfig} helpers for the Designer (WP-16): value-equality
 * (to compute the "unsaved changes" / dirty state) and normalisation of the
 * editor's working draft into the exact shape persisted to `widgets.config`.
 *
 * No React/DOM here so the dirty-tracking logic is trivially unit-testable.
 */
import type { WidgetConfig } from '@announceit/types';

/** Shallow value-equality for a `Record<string, string>` token map. */
function tokensEqual(a: Record<string, string>, b: Record<string, string>): boolean {
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every((key) => a[key] === b[key]);
}

/**
 * Structural value-equality for two configs. Used to decide whether the draft
 * differs from the last-saved config (drives Save enablement + discard confirm).
 */
export function configsEqual(a: WidgetConfig, b: WidgetConfig): boolean {
  return (
    a.themeId === b.themeId &&
    a.customCss === b.customCss &&
    a.customHtml === b.customHtml &&
    a.maxItems === b.maxItems &&
    tokensEqual(a.tokens, b.tokens)
  );
}

/**
 * Coerces a `maxItems` draft value into its persisted shape: `null` means
 * unbounded; a positive finite number is floored to an integer (very large
 * values are clamped to `Number.MAX_SAFE_INTEGER` to avoid scientific-notation
 * rendering downstream); anything else (NaN, non-finite, `<= 0` after flooring)
 * collapses to `null`. Flooring happens BEFORE the positivity check so that
 * fractional values `0 < value < 1` floor to `0` and are treated as unbounded.
 */
function normalizeMaxItems(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  const n = Math.floor(Math.min(value, Number.MAX_SAFE_INTEGER));
  return n > 0 ? n : null;
}

/**
 * Normalises a draft config into the persisted shape: empty custom CSS/HTML
 * collapse to `null`, and token values are copied into a fresh object so the
 * stored config never aliases editor state.
 */
export function normalizeConfig(config: WidgetConfig): WidgetConfig {
  const customCss = (config.customCss ?? '').trim();
  const customHtml = (config.customHtml ?? '').trim();
  return {
    themeId: config.themeId,
    tokens: { ...config.tokens },
    customCss: customCss.length > 0 ? customCss : null,
    customHtml: customHtml.length > 0 ? customHtml : null,
    maxItems: normalizeMaxItems(config.maxItems),
  };
}
