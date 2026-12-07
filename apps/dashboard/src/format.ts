/**
 * Shared display formatting for money and dates.
 *
 * Money is always whole cents at the API boundary; formatting is the only
 * place dollars appear. These are presentation helpers only — the dashboard
 * never computes billable charges (Stripe is the billing source of truth).
 */

/**
 * Formats whole cents as dollars with cents precision (`$9.60`).
 *
 * @param cents - Amount in whole cents.
 * @returns Dollar string with two fraction digits.
 */
export function formatUsdCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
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
