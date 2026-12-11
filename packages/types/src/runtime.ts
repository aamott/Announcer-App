/**
 * Contracts for the widget runtime (Cloudflare Worker) public responses.
 * Consumed by the embed loader and the worker in `apps/widget-runtime`.
 */
import type { WidgetConfig } from './models.js';

/** A single announcement as delivered to an embedded widget. */
export interface PublicAnnouncement {
  readonly id: string;
  readonly title: string;
  readonly content: string;
  readonly sortOrder: number;
}

/** Payload served at the public widget endpoint. */
export interface WidgetRuntimePayload {
  readonly widgetId: string;
  readonly config: WidgetConfig;
  readonly announcements: readonly PublicAnnouncement[];
  /**
   * Trusted, server-rendered output for the embed loader. The raw fields above
   * remain during the transition for consumers that have not adopted this
   * contract; new loaders must prefer this escaped output.
   */
  readonly rendered: {
    readonly css: string;
    readonly markup: string;
    readonly state: 'content' | 'empty';
  };
  /** Browser cache TTL in seconds (default 30; premium may customize). */
  readonly cacheTtlSeconds: number;
}

/** Served instead of content when the account is at its spending cap. */
export interface WidgetRestrictedPayload {
  readonly widgetId: string;
  readonly restricted: true;
  /** `null` means disappear; a non-empty value is owner-approved public copy. */
  readonly message: string | null;
}

/**
 * Served instead of content for lifecycle-unavailable widgets (draft,
 * archived, soft-deleted). Never billable; never records usage.
 *
 * The contract is deliberately generic: it never reveals whether the widget
 * was archived vs deleted, nor any billing/internal lifecycle detail. The
 * only distinction is visitor-facing rendering:
 * - `empty` — draft widgets render nothing yet.
 * - `unavailable` — archived/deleted widgets render a generic notice.
 */
export interface WidgetUnavailablePayload {
  readonly widgetId: string;
  readonly unavailable: true;
  /** Visitor-facing rendering hint; carries no internal lifecycle detail. */
  readonly state: 'empty' | 'unavailable';
}

export type WidgetRuntimeResponse =
  WidgetRuntimePayload | WidgetRestrictedPayload | WidgetUnavailablePayload;

/**
 * Normalizes `maxItems` into a positive integer limit, or `null` when the
 * feed is unbounded. `null`, non-finite, non-positive, and fractional values
 * below one are unbounded; large finite values are clamped before flooring so
 * they never render in scientific notation in a PostgREST query.
 */
export function normalizeMaxItems(maxItems: number | null | undefined): number | null {
  if (maxItems == null || !Number.isFinite(maxItems)) return null;
  const n = Math.floor(Math.min(maxItems, Number.MAX_SAFE_INTEGER));
  return n > 0 ? n : null;
}

/**
 * Unparseable bounds fail closed. Missing bounds preserve published-only
 * serving for legacy announcements.
 *
 * Returns true when `now` is inside the half-open scheduling window.
 *
 * @param startsAt - ISO-8601 window start, or null/undefined for "started".
 * @param endsAt - ISO-8601 window end, or null/undefined for "no end".
 * @param now - The serving instant (epoch ms).
 */
export function isWithinScheduleWindow(
  startsAt: string | null | undefined,
  endsAt: string | null | undefined,
  now: number,
): boolean {
  if (startsAt != null) {
    const start = Date.parse(startsAt);
    // Inclusive lower bound: exactly at the start instant the item is live.
    if (Number.isNaN(start) || now < start) return false;
  }
  if (endsAt != null) {
    const end = Date.parse(endsAt);
    // Exclusive upper bound: exactly at the end instant the item has ended.
    if (Number.isNaN(end) || now >= end) return false;
  }
  return true;
}
