/**
 * Decorative stroke icons for the widget page (back arrow, brush, gear, plus).
 * Mirror the mockup glyphs (plans/ui-overhaul/mockup/widget.html). Accessible
 * names always live on the surrounding link/button — never on the svg.
 */
import type { ReactNode, SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

function Svg({ children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function BackArrowIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M19 12H5" />
      <path d="M11 6l-6 6 6 6" />
    </Svg>
  );
}

/** Brush/pencil glyph for the Customize action. */
export function BrushIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M18.4 2.6a2 2 0 012.9 2.9L11 15.8 8.2 13z" />
      <path d="M7 14.5c-2 0-3.5 1.6-3.5 3.5 0 1.4-.8 2.3-1.5 2.5 1 .9 2.6 1.5 4 1.5 2.5 0 4.5-2 4.5-4.5z" />
    </Svg>
  );
}

export function GearIcon(props: IconProps) {
  // Classic eight-tooth cog geometry (lucide-style) — reads cleanly at 16px.
  return (
    <Svg {...props}>
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </Svg>
  );
}

/** Two-person glyph for the Share entry when faces have not loaded. */
export function PeopleIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c1.2-3.6 4-5 6.5-5s5.3 1.4 6.5 5" />
      <path d="M16 4.5a3.5 3.5 0 010 7" />
      <path d="M18.5 15.4c1.6.8 2.7 2.2 3.3 4.6" />
    </Svg>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  );
}
