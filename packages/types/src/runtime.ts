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

export type WidgetRuntimeResponse = WidgetRuntimePayload | WidgetRestrictedPayload;
