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
    readonly feedLabel: string;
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
  | WidgetRuntimePayload
  | WidgetRestrictedPayload
  | WidgetUnavailablePayload;
