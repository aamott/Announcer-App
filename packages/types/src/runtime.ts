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

/** Requested by embed scripts that render the escaped server output. */
export const RENDERED_WIDGET_PAYLOAD_VERSION = '2';

/** Compact public payload for a rendered widget. */
export interface RenderedWidgetPayload {
  readonly widgetId: string;
  readonly rendered: {
    readonly css: string;
    readonly markup: string;
    readonly state: 'content' | 'empty';
  };
  /** Browser cache TTL in seconds (default 30; premium may customize). */
  readonly cacheTtlSeconds: number;
}

/** Unversioned compatibility payload, also retained in the shared content snapshot. */
export interface WidgetRuntimePayload extends RenderedWidgetPayload {
  readonly config: Omit<WidgetConfig, 'allowedDomains'>;
  readonly announcements: readonly PublicAnnouncement[];
}

/** Served instead of content when the account is at its spending cap. */
export interface WidgetRestrictedPayload {
  readonly widgetId: string;
  readonly restricted: true;
  /** `null` means disappear; a non-empty value is owner-approved public copy. */
  readonly message: string | null;
}

/**
 * Served instead of content when a widget is unavailable or the embedding
 * site is unapproved. No usage is recorded.
 *
 * The contract is deliberately generic: it never reveals whether the widget
 * was archived vs deleted, nor any billing/internal lifecycle detail. The
 * only distinction is visitor-facing rendering:
 * - `empty` — draft widgets render nothing yet.
 * - `unavailable` — archived/deleted widgets render a generic notice.
 * - `unapproved-site` — asks the site maintainer to obtain approval or remove the embed.
 */
export interface WidgetUnavailablePayload {
  readonly widgetId: string;
  readonly unavailable: true;
  /** Visitor-facing rendering hint; carries no internal lifecycle detail. */
  readonly state: 'empty' | 'unavailable' | 'unapproved-site';
}

export type WidgetRuntimeResponse =
  WidgetRuntimePayload | RenderedWidgetPayload | WidgetRestrictedPayload | WidgetUnavailablePayload;

export const DEFAULT_MAX_ITEMS = 15;
export const MAX_MAX_ITEMS = 25;
/** Per-item public text budget, leaving room below an 8 KiB serialized payload. */
export const MAX_PUBLIC_ANNOUNCEMENT_TEXT_BYTES = 8064;

const textEncoder = new TextEncoder();

function serializedTextBytes(value: string): number {
  return textEncoder.encode(JSON.stringify(value)).byteLength;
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

export const MAX_APPROVED_EMBED_DOMAINS = 20;
const DOMAIN_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** Accepts a domain or web URL and stores its canonical, exact hostname. */
export function normalizeEmbedDomain(input: string): string | null {
  const value = input.trim();
  if (value.length === 0 || /[\s\\]/.test(value)) return null;
  try {
    const url = new URL(value.includes('://') ? value : `https://${value}`);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    const hostname = url.hostname.replace(/\.$/, '');
    if (hostname.length > 253 || !hostname.split('.').every((label) => DOMAIN_LABEL.test(label)))
      return null;
    return hostname;
  } catch {
    return null;
  }
}
