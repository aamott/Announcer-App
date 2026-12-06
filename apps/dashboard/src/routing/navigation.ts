/**
 * Top-level navigation model. Matches the decided app-shell direction in
 * plans/ui-overhaul/01-app-shell.md (collapsible rail sidebar, Approach B).
 *
 * Sidebar grouping: MAIN (operational publishing navigation) vs WORKSPACE
 * (account administration). On mobile the bottom bar keeps only the core
 * publishing destinations; Analytics and Billing stay reachable through the
 * user menu rather than crowding the bar.
 *
 * This is a SHARED shell file. Feature WPs should not edit the nav structure;
 * they add page bodies behind these routes. Future widget types reuse this model
 * without structural change.
 */
import type { ComponentType, SVGProps } from 'react';
import {
  AccountIcon,
  AnalyticsIcon,
  BillingIcon,
  ContentIcon,
  OverviewIcon,
  WidgetsIcon,
} from '../components/navIcons.js';

/** Icon components are decorative stroke svgs; labels always come from the item. */
export type NavIconComponent = ComponentType<SVGProps<SVGSVGElement>>;

export type NavGroupKey = 'main' | 'workspace';

export interface NavItem {
  readonly label: string;
  readonly path: string;
  /** Whether this destination appears in the mobile bottom nav. */
  readonly mobile: boolean;
  /** Sidebar grouping; the rail posture collapses groups to a hairline divider. */
  readonly group: NavGroupKey;
  readonly icon: NavIconComponent;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'Overview', path: '/overview', mobile: true, group: 'main', icon: OverviewIcon },
  { label: 'Widgets', path: '/widgets', mobile: true, group: 'main', icon: WidgetsIcon },
  { label: 'Content', path: '/content', mobile: true, group: 'main', icon: ContentIcon },
  { label: 'Analytics', path: '/analytics', mobile: false, group: 'main', icon: AnalyticsIcon },
  { label: 'Billing', path: '/billing', mobile: false, group: 'workspace', icon: BillingIcon },
  { label: 'Account', path: '/account', mobile: true, group: 'workspace', icon: AccountIcon },
];

/** Sidebar group ordering and headings (expanded posture only). */
export const NAV_GROUPS: readonly { key: NavGroupKey; label: string }[] = [
  { key: 'main', label: 'Main' },
  { key: 'workspace', label: 'Workspace' },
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
