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
import {
  fetchPublishedAnnouncements,
  fetchWidget,
  insertUsageEvent,
  markFirstServedAt,
  type WidgetRow,
} from './supabase.js';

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
 * Lifecycle-aware result of loading a widget for public serving.
 *
 * - `missing` — no such widget (404).
 * - `unavailable` — draft/archived/soft-deleted. NEVER billable, never counts
 *   usage, never evaluates billing. `state` is the visitor-facing rendering
 *   hint only; it never reveals archived-vs-deleted or billing detail.
 * - `ready` — an active, live widget payload plus the `first_served_at` value
 *   read with it, so the caller can instrument browser-embed first-served
 *   evidence exactly once.
 */
export type WidgetRuntimeState =
  | { readonly kind: 'missing' }
  | { readonly kind: 'unavailable'; readonly state: 'empty' | 'unavailable' }
  | {
      readonly kind: 'ready';
      readonly payload: WidgetRuntimePayload;
      readonly firstServedAt: string | null;
    };

/**
 * Builds the runtime payload (config + published announcements) for a widget
 * row that is already known to be active and live.
 */
async function buildPayload(
  env: Env,
  widget: WidgetRow,
  defaultTtl: number,
): Promise<WidgetRuntimePayload> {
  const announcements = await fetchPublishedAnnouncements(env, widget.id, widget.config.maxItems);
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
 * Loads a widget's runtime state, applying lifecycle semantics:
 *
 * - `draft` renders nothing yet (`empty`).
 * - `archived` and soft-deleted widgets share one generic unavailable
 *   contract; neither state is distinguishable to visitors.
 * - Rows missing lifecycle columns (pre-migration fixtures/rows) are treated
 *   as active + live, matching the migration backfill.
 *
 * @param env - Worker environment (Supabase creds).
 * @param widgetId - Public widget identifier from the request path.
 * @param defaultTtl - Default browser cache TTL in seconds.
 */
export async function loadWidgetRuntimeState(
  env: Env,
  widgetId: string,
  defaultTtl: number,
): Promise<WidgetRuntimeState> {
  const widget = await fetchWidget(env, widgetId);
  if (!widget) return { kind: 'missing' };

  const status = widget.status ?? 'active';
  const deletedAt = widget.deleted_at ?? null;
  if (deletedAt || status === 'archived') {
    return { kind: 'unavailable', state: 'unavailable' };
  }
  if (status === 'draft') {
    return { kind: 'unavailable', state: 'empty' };
  }

  const payload = await buildPayload(env, widget, defaultTtl);
  return { kind: 'ready', payload, firstServedAt: widget.first_served_at ?? null };
}

/**
 * Records browser-embed first-served evidence exactly once, out-of-band.
 *
 * Only a real active-widget payload (including a restricted active payload)
 * whose request passed the caller's browser-embed origin check may trigger
 * this; callers must never invoke it for draft/archived/deleted/404 responses
 * or direct curl/no-Origin payload hits. The null-only update in
 * `markFirstServedAt` makes the write idempotent; the already-set fast path
 * avoids a pointless write per serve. Failure is logged and swallowed:
 * instrumentation must never break serving.
 *
 * @param env - Worker environment (Supabase creds).
 * @param widgetId - The widget that was served.
 * @param firstServedAt - The value read with the widget row; non-null means
 *   first-served was already recorded and no write is needed.
 */
export async function recordFirstServed(
  env: Env,
  widgetId: string,
  firstServedAt: string | null,
): Promise<void> {
  if (firstServedAt) return;
  try {
    await markFirstServedAt(env, widgetId);
  } catch (error) {
    console.warn('[AnnounceIt] first-served instrumentation failed', error);
  }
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
