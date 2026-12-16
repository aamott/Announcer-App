/**
 * Data access for the widget runtime.
 *
 * Reads widget config + published announcements from Supabase and records
 * billable views. WP-15 adds fraud guards (see `fraud.ts`) around
 * `recordBillableView`, and the serving-restriction guard (`billing-guard.ts`)
 * gates serving vs. the restricted state in `index.ts`.
 */
import {
  normalizeMaxItems,
  resolveIncludeUpTo,
  type PublicAnnouncement,
  type WidgetRuntimePayload,
} from '@announceit/types';
import { buildEffectiveCss, buildWidgetMarkup } from '@announceit/widget-renderer';
import { logBillingOperation } from './billing-telemetry.js';
import type { Env } from './env.js';
import {
  fetchPublishedAnnouncements,
  fetchWidget,
  insertUsageEvent,
  markFirstServedAt,
  type WidgetRow,
} from './supabase.js';

/**
 * Defensively caps the feed even if the fetch path stops applying a query limit.
 */
export function capAnnouncements(
  announcements: readonly PublicAnnouncement[],
  includeUpTo: number | null,
): PublicAnnouncement[] {
  return announcements.slice(0, normalizeMaxItems(includeUpTo));
}

/**
 * Lifecycle-aware result of loading the widget row for public serving.
 *
 * - `missing` — no such widget (404).
 * - `unavailable` — draft/archived/soft-deleted. NEVER billable, never counts
 *   usage, never evaluates billing. `state` is the visitor-facing rendering
 *   hint only; it never reveals archived-vs-deleted or billing detail.
 * - `active` — an active, live widget row. The caller evaluates billing before
 *   paying the announcement/rendering cost, then instruments browser-embed
 *   first-served evidence exactly once through `firstServedAt`.
 */
export type WidgetServingState =
  | { readonly kind: 'missing' }
  | { readonly kind: 'unavailable'; readonly state: 'empty' | 'unavailable' }
  | {
      readonly kind: 'active';
      readonly widget: WidgetRow;
      readonly firstServedAt: string | null;
    };

/**
 * Builds the runtime payload (config + published announcements) for a widget
 * row that is already known to be active, live, and allowed to serve content.
 */
export async function buildWidgetRuntimePayload(
  env: Env,
  widget: WidgetRow,
  defaultTtl: number,
): Promise<WidgetRuntimePayload> {
  // The canonical renderer sanitizes collaborator CSS and escapes
  // announcement fields, so the embed loader receives one trusted rendering
  // contract rather than rebuilding user content in the browser. Raw config
  // and announcement fields remain transitional compatibility data and are
  // not trusted rendering input.
  const config = { ...widget.config };
  delete config.allowedDomains;
  const type = widget.type ?? 'announcement';
  const isCallout = type === 'callout';
  let announcements: PublicAnnouncement[] = [];
  if (!isCallout) {
    const started = performance.now();
    const includeUpTo = resolveIncludeUpTo(config);
    const published = await fetchPublishedAnnouncements(env, widget.id, includeUpTo);
    logBillingOperation('announcement_read', 'ok', started);
    announcements = capAnnouncements(published, includeUpTo);
  }
  const markup = buildWidgetMarkup(type, config, announcements);
  const hasContent = isCallout ? markup.length > 0 : announcements.length > 0;
  return {
    widgetId: widget.id,
    config,
    announcements,
    rendered: {
      css: buildEffectiveCss(config, type),
      markup,
      state: hasContent ? 'content' : 'empty',
    },
    cacheTtlSeconds: defaultTtl,
  };
}

/**
 * Loads a widget row and applies lifecycle semantics without fetching content:
 *
 * - `draft` renders nothing yet (`empty`).
 * - `archived` and soft-deleted widgets share one generic unavailable
 *   contract; neither state is distinguishable to visitors.
 * - Rows missing lifecycle columns (pre-migration fixtures/rows) are treated
 *   as active + live, matching the migration backfill.
 *
 * Content loading is deliberately separate so the serving path can evaluate
 * billing first and avoid announcement/rendering work for restricted widgets.
 *
 * @param env - Worker environment (Supabase creds).
 * @param widgetId - Public widget identifier from the request path.
 */
export async function loadWidgetServingState(
  env: Env,
  widgetId: string,
): Promise<WidgetServingState> {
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

  return { kind: 'active', widget, firstServedAt: widget.first_served_at ?? null };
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
 * @returns Whether a usage event was recorded.
 */
export async function recordBillableView(
  env: Env,
  widgetId: string,
  decision?: {
    readonly billable: boolean;
    readonly ownerId?: string;
    readonly paygCycleId?: string;
  },
): Promise<boolean> {
  if (decision?.billable === false) return false;
  await insertUsageEvent(env, widgetId, 1, decision?.ownerId, decision?.paygCycleId);
  return true;
}
