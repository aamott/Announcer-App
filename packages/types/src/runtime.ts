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
  /** Browser cache TTL in seconds (default 30; premium may customize). */
  readonly cacheTtlSeconds: number;
}

/** Served instead of content when the account is at its spending cap. */
export interface WidgetRestrictedPayload {
  readonly widgetId: string;
  readonly restricted: true;
  readonly message: 'Announcements temporarily unavailable.';
}

export type WidgetRuntimeResponse = WidgetRuntimePayload | WidgetRestrictedPayload;
