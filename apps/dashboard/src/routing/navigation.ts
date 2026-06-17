/**
 * Top-level navigation model. Matches the Phase 1 IA in PHASE_1_UI_PLAN.md and
 * PHASE_1_UI_IMPLEMENTATION_BRIEF.md.
 *
 * Desktop (left rail): Overview, Widgets, Content, Analytics, Billing, Account.
 * Mobile (bottom nav): Overview, Widgets, Content, Account (Analytics + Billing
 * reachable from Account on smaller screens).
 *
 * This is a SHARED shell file. Feature WPs should not edit the nav structure;
 * they add page bodies behind these routes. Future widget types reuse this model
 * without structural change.
 */
export interface NavItem {
  readonly label: string;
  readonly path: string;
  /** Whether this destination appears in the mobile bottom nav. */
  readonly mobile: boolean;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Overview', path: '/overview', mobile: true },
  { label: 'Widgets', path: '/widgets', mobile: true },
  { label: 'Content', path: '/content', mobile: true },
  { label: 'Analytics', path: '/analytics', mobile: false },
  { label: 'Billing', path: '/billing', mobile: false },
  { label: 'Account', path: '/account', mobile: true },
];

/** Widget-detail sub-sections. Generic across widget types by design.
 * `overview` is the lightweight landing tab (UI-C) and the detail index target. */
export const WIDGET_TABS = [
  { label: 'Overview', segment: 'overview' },
  { label: 'Content', segment: 'content' },
  { label: 'Design', segment: 'design' },
  { label: 'Analytics', segment: 'analytics' },
  { label: 'Sharing', segment: 'sharing' },
  { label: 'Settings', segment: 'settings' },
] as const;

export type WidgetTabSegment = (typeof WIDGET_TABS)[number]['segment'];
