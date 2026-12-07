/**
 * Stroke icons for the app-shell navigation (sidebar rail, mobile bottom nav,
 * user menu). Paths mirror the shell mockups (plans/ui-overhaul/mockup/shell-*.html).
 *
 * Icons are decorative: accessible names live on the surrounding link/button
 * text or `sr-only` labels, so every icon is `aria-hidden`.
 */
import type { ReactNode, SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

/** Shared SVG wrapper: 20x20 viewBox, currentColor stroke, hidden from AT. */
function Svg({ children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export function OverviewIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 9.2 10 3l7 6.2" />
      <path d="M5 8v9h10V8" />
      <path d="M8.2 17v-4.5h3.6V17" />
    </Svg>
  );
}

export function WidgetsIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3" y="3" width="6" height="6" rx="1.2" />
      <rect x="11" y="3" width="6" height="6" rx="1.2" />
      <rect x="3" y="11" width="6" height="6" rx="1.2" />
      <rect x="11" y="11" width="6" height="6" rx="1.2" />
    </Svg>
  );
}

export function ContentIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4" y="3" width="12" height="14" rx="1.5" />
      <path d="M7 7h6M7 10h6M7 13h4" />
    </Svg>
  );
}

export function AnalyticsIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 16V9M10 16V4M16 16v-5" />
      <path d="M3 17h14" />
    </Svg>
  );
}

export function BillingIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2.5" y="4.5" width="15" height="11" rx="1.5" />
      <path d="M2.5 8h15" />
      <path d="M6 12.5h4" />
    </Svg>
  );
}

export function AccountIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="10" cy="7" r="3.2" />
      <path d="M4 16.5c1-3 3.2-4.5 6-4.5s5 1.5 6 4.5" />
    </Svg>
  );
}

/** Sidebar collapse control: chevron collapsing toward the rail edge. */
export function CollapseSidebarIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12.5 4.5 7 10l5.5 5.5" />
      <path d="M4 4.5v11" />
    </Svg>
  );
}

/** Sidebar expand control: chevron pushing away from the rail edge. */
export function ExpandSidebarIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M7.5 4.5 13 10l-5.5 5.5" />
      <path d="M16 4.5v11" />
    </Svg>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <Svg strokeWidth="2" {...props}>
      <path d="m5.5 7.5 4.5 4.5 4.5-4.5" />
    </Svg>
  );
}
