/**
 * Accessible "kebab" (overflow) menu used to hold a card's secondary and
 * destructive actions (plans/phase-1-ui-widgets.md). Reusable and
 * presentational: callers pass the menu contents via a render prop so they can
 * compose links, buttons, permission gates, and confirm flows.
 *
 * Behaviour:
 * - Trigger is a button with `aria-haspopup="menu"` / `aria-expanded`.
 * - The popup is a `role="menu"` container; items use `role="menuitem"`.
 * - Closes on Escape or an outside click. It does NOT auto-close on internal
 *   clicks so multi-step actions (e.g. an inline delete confirmation) keep
 *   working; navigation items unmount via the route change, and other items can
 *   call the provided `close` callback explicitly.
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cva } from 'class-variance-authority';
import { cn } from '@announceit/ui';

/** Shared appearance for menu items (buttons and links), with a danger tone. */
const menuItemVariants = cva(
  `
    block w-full cursor-pointer rounded-control px-3 py-2 text-left font-semibold
    transition-feedback
    hover:bg-surface
  `,
  {
    variants: {
      tone: {
        default: 'text-foreground',
        danger: 'text-danger',
      },
    },
    defaultVariants: {
      tone: 'default',
    },
  },
);

export interface KebabMenuProps {
  /** Accessible label for the trigger, e.g. `Actions for {widget name}`. */
  readonly label: string;
  /** Menu contents; receives a `close` callback for items that should dismiss. */
  readonly children: (close: () => void) => ReactNode;
  /** Optional extra class on the wrapper for layout composition. */
  readonly className?: string | undefined;
}

export function KebabMenu({ label, children, className }: KebabMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className={cn('relative flex-none', className)} ref={wrapperRef}>
      <button
        type="button"
        className="
          inline-flex size-9 cursor-pointer items-center justify-center rounded-control border
          border-border bg-canvas text-title leading-none text-foreground transition-feedback
          hover:bg-surface
        "
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden="true">⋮</span>
      </button>

      {open ? (
        <div
          id={menuId}
          className="
            absolute top-full right-0 z-20 mt-1 flex min-w-48 flex-col rounded-control border
            border-border bg-canvas p-1 shadow-card
          "
          role="menu"
          aria-label={label}
        >
          {children(close)}
        </div>
      ) : null}
    </div>
  );
}

/** A button menu item. Set `danger` for destructive styling. */
export function MenuItemButton({
  onClick,
  danger = false,
  disabled = false,
  children,
}: {
  readonly onClick: () => void;
  readonly danger?: boolean;
  readonly disabled?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className={menuItemVariants({ tone: danger ? 'danger' : 'default' })}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** A navigation menu item. Calls `onSelect` (e.g. to close the menu) on click. */
export function MenuItemLink({
  to,
  onSelect,
  children,
}: {
  readonly to: string;
  readonly onSelect?: () => void;
  readonly children: ReactNode;
}) {
  return (
    <Link role="menuitem" className={menuItemVariants()} to={to} onClick={onSelect}>
      {children}
    </Link>
  );
}

/** A visual separator before destructive actions. */
export function MenuDivider() {
  return <div className="my-1 h-px bg-border" role="separator" />;
}
