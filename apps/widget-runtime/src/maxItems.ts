/**
 * Shared `maxItems` normalization for the widget runtime deploy unit.
 * Kept deliberately small and local to the worker; dashboard preview code has
 * its own contract in a separate deploy unit.
 */

/**
 * Normalizes `maxItems` into a positive integer limit, or `null` when the
 * feed is unbounded. `null`, non-finite, non-positive, and fractional values
 * below one are unbounded; large finite values are clamped before flooring so
 * they never render in scientific notation in a PostgREST query.
 */
export function normalizeMaxItemsLimit(maxItems: number | null): number | null {
  if (maxItems === null || !Number.isFinite(maxItems)) return null;
  const n = Math.floor(Math.min(maxItems, Number.MAX_SAFE_INTEGER));
  return n > 0 ? n : null;
}
