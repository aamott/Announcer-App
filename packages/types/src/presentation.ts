/**
 * Type-aware presentation contract for widget layout, browsing, placement, and
 * Designer-owned item counts. Values live in widget JSONB config, so these
 * pure normalizers are the runtime/API boundary for untrusted browser input.
 */
import type { WidgetConfig, WidgetType } from './models.js';
import { normalizeMaxItems } from './runtime.js';

/** Public placement families. Stage 1 serves only truthful inline placement. */
export type WidgetPlacement = 'inline' | 'top-bar' | 'bottom-bar' | 'floating-corner';

/** Visitor browsing mechanism supplied by a layout. */
export type WidgetBrowsingMode = 'none' | 'arrows-dots' | 'scroll' | 'disclosure';

/** Metadata for one type-aware visual layout preset. */
export interface WidgetLayoutDef {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly browsing: WidgetBrowsingMode;
  /** Default visible-at-once when the layout uses that concept; null means all included items. */
  readonly defaultVisibleAtOnce: number | null;
  /** Whether users may tune the visible count; fixed-count layouts such as one-at-a-time may not. */
  readonly visibleCountConfigurable?: boolean;
}

/** Type-aware layout catalogue. Ids are stable persisted config values. */
export const WIDGET_LAYOUTS: Readonly<Record<WidgetType, readonly WidgetLayoutDef[]>> = {
  announcement: [
    {
      id: 'feed',
      label: 'Feed / list',
      description: 'Show every included announcement in a vertical list.',
      browsing: 'none',
      defaultVisibleAtOnce: null,
    },
    {
      id: 'one-at-a-time',
      label: 'One at a time',
      description: 'Show one announcement with arrows and dots for browsing.',
      browsing: 'arrows-dots',
      defaultVisibleAtOnce: 1,
    },
    {
      id: 'card-row',
      label: 'Card row',
      description: 'Show several cards in a horizontal swipe/scroll row.',
      browsing: 'scroll',
      defaultVisibleAtOnce: 3,
      visibleCountConfigurable: true,
    },
  ],
  callout: [
    {
      id: 'inline-card',
      label: 'Inline card',
      description: 'A single inline callout card.',
      browsing: 'none',
      defaultVisibleAtOnce: null,
    },
  ],
  blog: [
    {
      id: 'reading-list',
      label: 'Reading list',
      description: 'A simple expandable list of posts.',
      browsing: 'disclosure',
      defaultVisibleAtOnce: null,
    },
    {
      id: 'featured-list',
      label: 'Featured first post',
      description: 'Open the first post by default and keep the rest expandable.',
      browsing: 'disclosure',
      defaultVisibleAtOnce: null,
    },
  ],
  faq: [
    {
      id: 'accordion-multi',
      label: 'Multi-open accordion',
      description: 'Visitors can open multiple answers at once.',
      browsing: 'disclosure',
      defaultVisibleAtOnce: null,
    },
    {
      id: 'accordion-single',
      label: 'One open at a time',
      description: 'Opening one answer closes the others.',
      browsing: 'disclosure',
      defaultVisibleAtOnce: null,
    },
  ],
};

/** First preset is the safe type-aware default. */
export function defaultLayoutForType(type: WidgetType): string {
  return WIDGET_LAYOUTS[type][0]?.id ?? 'feed';
}

/** Returns the valid layout definition, falling back to the type default. */
export function layoutDefForType(
  type: WidgetType,
  layout: string | null | undefined,
): WidgetLayoutDef {
  const layouts = WIDGET_LAYOUTS[type];
  return layouts.find((candidate) => candidate.id === layout) ?? layouts[0]!;
}

/** Invalid or missing layout values are ignored in favor of the type default. */
export function normalizeLayout(type: WidgetType, layout: string | null | undefined): string {
  return layoutDefForType(type, layout).id;
}

/**
 * Stage 1 normalizes every placement to inline. Future shell strings remain
 * recognized in the type so old configs can round-trip without runtime support.
 */
export function normalizePlacement(_placement: string | null | undefined): WidgetPlacement {
  return 'inline';
}

function positiveFinite(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Resolves the payload inclusion cap. A valid new `includeUpTo` wins; a valid
 * legacy `maxItems` is the migration input; invalid values are ignored before
 * the shared 15-default/25-maximum guardrail is applied.
 */
export function resolveIncludeUpTo(config: Pick<WidgetConfig, 'includeUpTo' | 'maxItems'>): number {
  return normalizeMaxItems(positiveFinite(config.includeUpTo) ?? positiveFinite(config.maxItems));
}

/**
 * Resolves visible-at-once for the type/layout. Layouts without a visible-count
 * concept report the full inclusion count because every included item is visible.
 */
export function resolveVisibleAtOnce(
  config: Pick<WidgetConfig, 'layout' | 'visibleAtOnce'>,
  type: WidgetType,
  includeUpTo: number,
): number {
  const layout = layoutDefForType(type, config.layout);
  if (layout.defaultVisibleAtOnce === null) return includeUpTo;
  const raw = layout.visibleCountConfigurable
    ? (positiveFinite(config.visibleAtOnce) ?? layout.defaultVisibleAtOnce)
    : layout.defaultVisibleAtOnce;
  const count = Math.floor(raw);
  const validCount = count > 0 ? count : layout.defaultVisibleAtOnce;
  return Math.max(1, Math.min(includeUpTo, validCount));
}

/** Whether the layout has a visible-at-once concept at all. */
export function layoutUsesVisibleCount(
  type: WidgetType,
  layout: string | null | undefined,
): boolean {
  return layoutDefForType(type, layout).defaultVisibleAtOnce !== null;
}

/** Whether the layout exposes visible-at-once as a user-tunable control. */
export function layoutVisibleCountConfigurable(
  type: WidgetType,
  layout: string | null | undefined,
): boolean {
  return layoutDefForType(type, layout).visibleCountConfigurable === true;
}

/** Only item-browsing layouts may rotate; disclosure and static lists may not. */
export function layoutSupportsAutoRotate(
  type: WidgetType,
  layout: string | null | undefined,
): boolean {
  const browsing = layoutDefForType(type, layout).browsing;
  return browsing === 'arrows-dots' || browsing === 'scroll';
}

/** Advanced auto-rotate cadence, clamped to a small accessible range. */
export function resolveAutoRotateSeconds(value: number | null | undefined): number {
  const seconds = positiveFinite(value) ?? 6;
  return Math.max(2, Math.min(30, Math.floor(seconds)));
}

/** Complete normalized presentation facts used by renderer, runtime, and UI. */
export function resolveWidgetPresentation(config: WidgetConfig, type: WidgetType) {
  const layout = normalizeLayout(type, config.layout);
  const layoutDef = layoutDefForType(type, layout);
  const includeUpTo = resolveIncludeUpTo(config);
  return {
    placement: normalizePlacement(config.placement),
    layout,
    layoutDef,
    browsing: layoutDef.browsing,
    includeUpTo,
    visibleAtOnce: resolveVisibleAtOnce({ ...config, layout }, type, includeUpTo),
    usesVisibleCount: layoutUsesVisibleCount(type, layout),
    visibleCountConfigurable: layoutVisibleCountConfigurable(type, layout),
    autoRotate: config.autoRotate === true && layoutSupportsAutoRotate(type, layout),
    autoRotateSeconds: resolveAutoRotateSeconds(config.autoRotateSeconds),
  } as const;
}
