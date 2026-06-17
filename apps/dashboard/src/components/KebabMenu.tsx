/**
 * Accessible "kebab" (overflow) menu used to hold a card's secondary and
 * destructive actions (UI-B, PHASE_1_UI_IMPLEMENTATION_BRIEF.md). Reusable and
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
import styles from './KebabMenu.module.css';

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

  const wrapperClass = className ? `${styles.wrapper} ${className}` : styles.wrapper;

  return (
    <div className={wrapperClass} ref={wrapperRef}>
      <button
        type="button"
        className={styles.trigger}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden="true">⋮</span>
      </button>

      {open ? (
        <div id={menuId} className={styles.menu} role="menu" aria-label={label}>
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
  const cls = danger ? `${styles.item} ${styles.itemDanger}` : styles.item;
  return (
    <button type="button" role="menuitem" className={cls} disabled={disabled} onClick={onClick}>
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
    <Link role="menuitem" className={styles.item} to={to} onClick={onSelect}>
      {children}
    </Link>
  );
}

/** A visual separator before destructive actions. */
export function MenuDivider() {
  return <div className={styles.divider} role="separator" />;
}
