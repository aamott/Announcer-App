/**
 * Data access for the widget runtime.
 *
 * Reads widget config + published announcements from Supabase and records
 * billable views. WP-15 adds fraud guards (see `fraud.ts`) around
 * `recordBillableView`, and the spending-cap guard (`billing-guard.ts`) gates
 * serving vs. the restricted state in `index.ts`.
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
 * A billable view requires: widget loaded successfully, data delivered, the
 * request not fully satisfied from browser cache (see plans/features/billing.md),
 * AND that the request passed the WP-15 fraud guards (see `fraud.ts`). When a
 * fraud decision marks the view as non-billable it is skipped entirely — content
 * is still served to the visitor, but the view is not counted or charged.
 *
 * @param env - Worker environment (Supabase creds).
 * @param widgetId - The widget that was served.
 * @param decision - Optional fraud decision; when `billable` is `false` the view
 *   is not recorded. Omitting it preserves the original always-record behaviour.
 */
export async function recordBillableView(
  env: Env,
  widgetId: string,
  decision?: { readonly billable: boolean },
): Promise<void> {
  if (decision && !decision.billable) return;
  await insertUsageEvent(env, widgetId, 1);
}
