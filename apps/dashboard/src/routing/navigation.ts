/**
 * Top-level navigation model. Matches the Phase 1 IA in PHASE_1_UI_PLAN.md.
 *
 * Desktop: Home, Content, Widgets, Analytics, Billing, Account.
 * Mobile:  Home, Content, Widgets, Account (Analytics + Billing nested in Account).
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
  { label: 'Home', path: '/home', mobile: true },
  { label: 'Content', path: '/content', mobile: true },
  { label: 'Widgets', path: '/widgets', mobile: true },
  { label: 'Analytics', path: '/analytics', mobile: false },
  { label: 'Billing', path: '/billing', mobile: false },
  { label: 'Account', path: '/account', mobile: true },
];

/** Widget-detail sub-sections. Generic across widget types by design. */
export const WIDGET_TABS = [
  { label: 'Content', segment: 'content' },
  { label: 'Design', segment: 'design' },
  { label: 'Analytics', segment: 'analytics' },
  { label: 'Sharing', segment: 'sharing' },
  { label: 'Settings', segment: 'settings' },
] as const;

export type WidgetTabSegment = (typeof WIDGET_TABS)[number]['segment'];
