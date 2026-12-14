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

export const DEFAULT_MAX_ITEMS = 15;
export const MAX_MAX_ITEMS = 25;
/** Per-item public text budget, leaving room below an 8 KiB serialized payload. */
export const MAX_PUBLIC_ANNOUNCEMENT_TEXT_BYTES = 8064;

function utf8ByteLength(value: string): number {
  let bytes = 0;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff && index + 1 < value.length) {
      const next = value.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        index += 1;
      } else bytes += 3;
    } else bytes += 3;
  }
  return bytes;
}

function serializedTextBytes(value: string): number {
  return utf8ByteLength(JSON.stringify(value));
}

/** Matches the DB projection budget: JSON-serialized title bytes plus content bytes. */
export function measureAnnouncementTextBytes(title: string, content: string): number {
  return serializedTextBytes(title) + serializedTextBytes(content);
}

/** Converts legacy or invalid caps to the default and clamps supported caps. */
export function normalizeMaxItems(maxItems: number | null | undefined): number {
  if (maxItems == null || !Number.isFinite(maxItems)) return DEFAULT_MAX_ITEMS;
  const normalized = Math.floor(maxItems);
  return normalized > 0 ? Math.min(normalized, MAX_MAX_ITEMS) : DEFAULT_MAX_ITEMS;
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
