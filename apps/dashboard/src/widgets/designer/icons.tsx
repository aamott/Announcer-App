/**
 * Square line icons for the Designer navigation pane (WP-16).
 *
 * All icons share a 20x20 square viewBox so the controls read as a uniform row
 * of square buttons, per the owner's spec ("All icons are square"). Icons are
 * decorative; accessible names live on the surrounding buttons/labels.
 */
import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

/** Shared SVG wrapper enforcing the square viewBox + stroke styling. */
function Svg({ children, ...props }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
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

export function DesktopIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2.5" y="4" width="15" height="9.5" rx="1" />
      <path d="M7 17h6M10 13.5V17" />
    </Svg>
  );
}

export function TabletIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="5" y="2.5" width="10" height="15" rx="1.5" />
      <path d="M9 15h2" />
    </Svg>
  );
}

export function MobileIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="6.5" y="2.5" width="7" height="15" rx="1.5" />
      <path d="M9.25 15h1.5" />
    </Svg>
  );
}

export function CodeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M7 6.5 3.5 10 7 13.5M13 6.5 16.5 10 13 13.5" />
    </Svg>
  );
}

export function SaveIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 3.5h9l3 3V16.5H4z" />
      <path d="M7 3.5v4h5v-4M7 16.5v-4h6v4" />
    </Svg>
  );
}

export function DiscardIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 4v3.5H2.5" />
      <path d="M5.5 7.5A6 6 0 1 1 4 12" />
    </Svg>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M16.5 8A6.5 6.5 0 1 0 17 11.5" />
      <path d="M16.5 3.5v4h-4" />
    </Svg>
  );
}
