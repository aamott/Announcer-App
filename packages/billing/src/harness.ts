/**
 * Billing test harness (required by `plan docs/04_BILLING_AND_PAYG.MD`).
 *
 * Generates simulated usage (10 / 100 / 1000 / 10000 views) WITHOUT real traffic
 * so billing flows can be tested deterministically in unit, integration, and E2E
 * suites. This produces in-memory `UsageEvent`-shaped records; the integration
 * layer (WP-11/WP-17) is responsible for persisting them and reporting to Stripe.
 */
import type { UsageEvent } from '@announceit/types';

/** Standard view volumes the harness must be able to generate. */
export const HARNESS_VOLUMES = [10, 100, 1000, 10000] as const;

export interface GenerateUsageOptions {
  readonly widgetId: string;
  readonly totalViews: number;
  /** Spread events across this many buckets (default 1). */
  readonly buckets?: number;
  /** Base timestamp for the first bucket (default: now). */
  readonly startedAt?: Date;
  /** Milliseconds between buckets (default: 1 minute). */
  readonly bucketIntervalMs?: number;
}

/**
 * Generates deterministic in-memory usage events totalling `totalViews`.
 *
 * @param options - Generation options.
 * @returns Synthetic usage events (not yet persisted, not reported to Stripe).
 */
export function generateUsageEvents(options: GenerateUsageOptions): UsageEvent[] {
  const {
    widgetId,
    totalViews,
    buckets = 1,
    startedAt = new Date(),
    bucketIntervalMs = 60_000,
  } = options;

  if (totalViews < 0) throw new RangeError('totalViews must be non-negative');
  if (buckets < 1) throw new RangeError('buckets must be >= 1');

  const base = Math.floor(totalViews / buckets);
  const remainder = totalViews % buckets;

  const events: UsageEvent[] = [];
  for (let i = 0; i < buckets; i += 1) {
    const viewCount = base + (i < remainder ? 1 : 0);
    if (viewCount === 0) continue;
    const occurredAt = new Date(startedAt.getTime() + i * bucketIntervalMs).toISOString();
    events.push({
      id: `harness-${widgetId}-${i}`,
      widgetId,
      occurredAt,
      viewCount,
      billingReported: false,
    });
  }
  return events;
}

/** Sums the view counts across a set of usage events. */
export function totalViews(events: readonly UsageEvent[]): number {
  return events.reduce((sum, e) => sum + e.viewCount, 0);
}
