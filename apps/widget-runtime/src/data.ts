/**
 * Data access for the widget runtime.
 *
 * Reads widget config + published announcements from Supabase and records
 * billable views. WP-15 will add fraud guards around `recordBillableView`, and
 * billing's spending-cap evaluation will gate serving vs. the restricted state.
 */
import type { WidgetRuntimePayload } from '@announceit/types';
import type { Env } from './env.js';
import { fetchPublishedAnnouncements, fetchWidget, insertUsageEvent } from './supabase.js';

/**
 * Loads a widget's runtime payload (config + published announcements).
 *
 * @param env - Worker environment (Supabase creds).
 * @param widgetId - Public widget identifier from the request path.
 * @param defaultTtl - Default browser cache TTL in seconds.
 * @returns The payload, or `null` if the widget does not exist.
 */
export async function loadWidgetPayload(
  env: Env,
  widgetId: string,
  defaultTtl: number,
): Promise<WidgetRuntimePayload | null> {
  const widget = await fetchWidget(env, widgetId);
  if (!widget) return null;
  const announcements = await fetchPublishedAnnouncements(env, widgetId);
  return {
    widgetId: widget.id,
    config: widget.config,
    announcements,
    cacheTtlSeconds: defaultTtl,
  };
}

/**
 * Records a billable view for analytics + billing reporting.
 *
 * A billable view requires: widget loaded successfully, data delivered, and the
 * request not fully satisfied from browser cache (see 04_BILLING_AND_PAYG.MD).
 *
 * @param env - Worker environment (Supabase creds).
 * @param widgetId - The widget that was served.
 */
export async function recordBillableView(env: Env, widgetId: string): Promise<void> {
  // TODO(WP-15): fraud guards (rate limits, bot signatures) before counting.
  await insertUsageEvent(env, widgetId, 1);
}
