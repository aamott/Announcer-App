/**
 * Shared display formatting for money and dates.
 *
 * Money is always whole cents at the API boundary; formatting is the only
 * place dollars appear. These are presentation helpers only — the dashboard
 * never computes billable charges (Stripe is the billing source of truth).
 */

/** Shared USD formatter: grouping separators, sign before the currency symbol. */
const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

/**
 * Formats whole cents as dollars with cents precision (`$9.60`, `$1,200.00`).
 *
 * @param cents - Amount in whole cents.
 * @returns Dollar string with two fraction digits.
 */
export function formatUsdCents(cents: number): string {
  return usdFormatter.format(cents / 100);
}

/**
 * Formats an ISO-8601 timestamp as a short human date (`Dec 31`) in UTC.
 *
 * Billing period boundaries are UTC instants; rendering them in the browser
 * locale's time zone could shift the date by a day, so UTC is explicit.
 *
 * @param iso - ISO-8601 timestamp.
 * @returns Short month + day label.
 */
export function formatShortDateUtc(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
