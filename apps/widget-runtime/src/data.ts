/**
 * Data access for the widget runtime.
 *
 * Reads widget config + published announcements from Supabase and records
 * billable views. WP-15 adds fraud guards (see `fraud.ts`) around
 * `recordBillableView`, and the spending-cap guard (`billing-guard.ts`) gates
 * serving vs. the restricted state in `index.ts`.
 */
import type { PublicAnnouncement, WidgetRuntimePayload } from '@announceit/types';
import { buildAnnouncementFeedMarkup, buildEffectiveCss } from '@announceit/widget-renderer';
import type { Env } from './env.js';
import { sanitizeCustomCss } from './sanitize-css.js';
import { fetchPublishedAnnouncements, fetchWidget, insertUsageEvent } from './supabase.js';

/**
 * Caps an announcement feed to `maxItems` entries. `null`, non-positive, or
 * non-finite `maxItems` means unbounded (returns the input unchanged). Very
 * large values are clamped to `Number.MAX_SAFE_INTEGER` before flooring to
 * avoid scientific-notation rendering downstream. Flooring happens BEFORE the
 * positivity check so fractional values `0 < maxItems < 1` floor to `0` and
 * are treated as unbounded. This is a defensive guard — the fetch path also
 * applies a query limit — so the contract holds even if the fetch path changes.
 */
export function capAnnouncements(
  announcements: readonly PublicAnnouncement[],
  maxItems: number | null,
): PublicAnnouncement[] {
  if (maxItems === null || !Number.isFinite(maxItems)) {
    return [...announcements];
  }
  const n = Math.floor(Math.min(maxItems, Number.MAX_SAFE_INTEGER));
  return n > 0 ? announcements.slice(0, n) : [...announcements];
}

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
  const announcements = await fetchPublishedAnnouncements(env, widgetId, widget.config.maxItems);
  const cappedAnnouncements = capAnnouncements(announcements, widget.config.maxItems);
  // The worker sanitizes collaborator CSS before giving it to the shared
  // renderer. Announcement fields are escaped inside that renderer, so the
  // embed loader receives one trusted rendering contract rather than rebuilding
  // user content in the browser.
  const config = { ...widget.config, customCss: sanitizeCustomCss(widget.config.customCss) };
  return {
    widgetId: widget.id,
    config,
    announcements: cappedAnnouncements,
    rendered: {
      css: buildEffectiveCss(config),
      markup: buildAnnouncementFeedMarkup(config, cappedAnnouncements),
      state: cappedAnnouncements.length === 0 ? 'empty' : 'content',
      feedLabel: 'Announcements',
    },
    cacheTtlSeconds: defaultTtl,
  };
}

/**
 * Records a billable view for analytics + billing reporting.
 *
 * A billable view requires: the request reached the runtime, the widget loaded
 * successfully, data was delivered, AND the request passed the WP-15 fraud
 * guards (see `fraud.ts`). The plans/features/billing.md carve-out for
 * cache-satisfied loads is enforced upstream by the browser HTTP cache
 * (`Cache-Control: private, max-age` in `responses.ts`): a repeat load fully
 * satisfied from browser cache never reaches this worker, so there is nothing
 * to count. Conversely, EVERY request that does arrive here and is served
 * counts — the client cannot and must not signal cache state to skip billing
 * (a forgeable cache-hit flag would be a billing bypass). When a fraud
 * decision marks the view as non-billable it is skipped entirely — content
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
