/**
 * Accessible dropdown (overflow/"kebab") menu primitive.
 *
 * Promoted from the dashboard's KebabMenu for the UI overhaul primitive layer
 * (plans/ui-overhaul/pending-ui-primitives-large.md). Presentational and
 * unopinionated about contents: callers compose items via a render prop that
 * receives a `close` callback, so multi-step inline flows (e.g. a two-step
 * delete confirmation) can keep the menu open while simple actions close it.
 *
 * Behavior (WAI-ARIA menu button pattern):
 * - Trigger is a button with `aria-haspopup="menu"` / `aria-expanded`; click,
 *   Enter, or Space toggle it, ArrowDown opens focusing the first item and
 *   ArrowUp opens focusing the last item.
 * - The popup is a `role="menu"` container; items use `role="menuitem"` and
 *   are programmatically focused (all carry `tabIndex={-1}`).
 * - ArrowUp/ArrowDown cycle focus with wraparound; Home/End jump to the ends.
 * - Escape closes the menu and returns focus to the trigger. Tab closes the
 *   menu and returns focus to the trigger so focus is never lost into the
 *   unmounted popup. Outside pointer-down closes without moving focus.
 * - The menu does NOT close on internal clicks by itself; activating an item
 *   should call the provided `close` callback (which restores trigger focus),
 *   while navigation items typically unmount via the route change.
 *
 * Compose router links with the exported {@link dropdownMenuItemVariants} —
 * the shared package cannot depend on a router:
 *
 * ```tsx
 * <Link role="menuitem" tabIndex={-1} className={dropdownMenuItemVariants()} to={to} onClick={close}>
 *   Settings
 * </Link>
 * ```
 */
import { cva } from 'class-variance-authority';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  KeyboardEvent as ReactKeyboardEvent,
  ReactNode,
} from 'react';
import { cn } from '../utils/cn.js';

/** Shared appearance for menu items (buttons and composed links), with a danger tone. */
export const dropdownMenuItemVariants = cva(
  `
    block w-full cursor-pointer rounded-control px-3 py-2 text-left font-semibold
    transition-feedback
    hover:bg-surface
    focus-visible:bg-surface focus-visible:outline-2 focus-visible:outline-offset-1
    focus-visible:outline-primary
    disabled:cursor-not-allowed disabled:opacity-50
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

type MenuItemElement = HTMLElement;

function enabledMenuItems(menu: HTMLElement): MenuItemElement[] {
  return Array.from(
    menu.querySelectorAll<MenuItemElement>(
      '[role="menuitem"]:not(:disabled):not([aria-disabled="true"])',
    ),
  );
}

export interface DropdownMenuProps {
  /** Accessible label for the trigger, e.g. `Actions for {widget name}`. */
  readonly label: string;
  /** Menu contents; receives a `close` callback for items that should dismiss. */
  readonly children: (close: () => void) => ReactNode;
  /** Optional extra class on the positioning wrapper for layout composition. */
  readonly className?: string | undefined;
  /** Optional override for the trigger button content; defaults to the kebab glyph. */
  readonly trigger?: ReactNode;
  /** Optional extra class on the trigger button. */
  readonly triggerClassName?: string | undefined;
  /** Optional extra class on the popup menu container. */
  readonly menuClassName?: string | undefined;
  /** Horizontal alignment of the popup relative to the trigger. */
  readonly align?: 'start' | 'end';
  /**
   * Whether the `close` callback returns focus to the trigger. Set to `false`
   * when item activation moves focus elsewhere (e.g. into an editor). Escape
   * and Tab still restore trigger focus regardless.
   */
  readonly restoreFocusOnClose?: boolean;
}

export function DropdownMenu({
  label,
  children,
  className,
  trigger,
  triggerClassName,
  menuClassName,
  align = 'end',
  restoreFocusOnClose = true,
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();
  // Which item receives focus when the menu opens (ArrowUp opens on the last).
  const openFocusRef = useRef<'first' | 'last'>('first');
  // Close bookkeeping: focus returns to the trigger unless the user clicked away.
  const restoreFocusRef = useRef(false);
  const wasOpenRef = useRef(false);

  const closeMenu = useCallback((restoreFocus: boolean) => {
    restoreFocusRef.current = restoreFocus;
    setOpen(false);
  }, []);

  /** Consumer-facing close: item activation counts as a selection, so focus returns to the trigger unless opted out. */
  const close = useCallback(() => closeMenu(restoreFocusOnClose), [closeMenu, restoreFocusOnClose]);

  const openMenu = useCallback((focusTarget: 'first' | 'last') => {
    openFocusRef.current = focusTarget;
    setOpen(true);
  }, []);

  // Focus management across open/close transitions.
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      const menu = menuRef.current;
      if (!menu) return;
      const items = enabledMenuItems(menu);
      const target = openFocusRef.current === 'last' ? items[items.length - 1] : items[0];
      (target ?? menu).focus();
      return;
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      if (restoreFocusRef.current) {
        restoreFocusRef.current = false;
        triggerRef.current?.focus();
      }
    }
  }, [open]);

  // Outside pointer-down and Escape/Tab while open. Document-level because the
  // menu is a floating layer: dismissal must work regardless of where focus sits.
  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        closeMenu(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(true);
        return;
      }
      // Menus are transient: Tab dismisses rather than trapping. Focus returns
      // to the trigger so it is never lost into the unmounted popup.
      if (
        event.key === 'Tab' &&
        menuRef.current &&
        menuRef.current.contains(document.activeElement)
      ) {
        event.preventDefault();
        closeMenu(true);
      }
    }

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, closeMenu]);

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      openMenu('first');
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      openMenu('last');
    }
  };

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const key = event.key;
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) return;

    const menu = menuRef.current;
    if (!menu) return;
    const items = enabledMenuItems(menu);
    if (items.length === 0) return;

    const currentIndex = items.indexOf(document.activeElement as MenuItemElement);
    let nextIndex: number;
    if (key === 'Home') {
      nextIndex = 0;
    } else if (key === 'End') {
      nextIndex = items.length - 1;
    } else {
      const direction = key === 'ArrowDown' ? 1 : -1;
      nextIndex =
        currentIndex === -1 ? 0 : (currentIndex + direction + items.length) % items.length;
    }

    const next = items[nextIndex];
    if (!next) return;
    event.preventDefault();
    next.focus();
  };

  return (
    <div className={cn('relative flex-none', className)} ref={wrapperRef}>
      <button
        ref={triggerRef}
        type="button"
        className={cn(
          `
            inline-flex size-9 cursor-pointer items-center justify-center rounded-control border
            border-border bg-canvas text-title leading-none text-foreground transition-feedback
            hover:bg-surface
            focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
          `,
          triggerClassName,
        )}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? closeMenu(false) : openMenu('first'))}
        onKeyDown={handleTriggerKeyDown}
      >
        {trigger ?? <span aria-hidden="true">⋮</span>}
      </button>

      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          className={cn(
            `
              absolute top-full z-20 mt-1 flex min-w-48 flex-col rounded-control border
              border-border bg-canvas p-1 shadow-card
            `,
            align === 'end' ? 'right-0' : 'left-0',
            menuClassName,
          )}
          role="menu"
          aria-label={label}
          tabIndex={-1}
          onKeyDown={handleMenuKeyDown}
        >
          {children(close)}
        </div>
      ) : null}
    </div>
  );
}

export interface DropdownMenuItemProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Destructive styling for irreversible actions. */
  readonly danger?: boolean;
  readonly children: ReactNode;
}

/** A button menu item. Remember to call the menu's `close` in `onClick` when appropriate. */
export function DropdownMenuItem({
  danger = false,
  className,
  children,
  type = 'button',
  tabIndex = -1,
  ...rest
}: DropdownMenuItemProps) {
  return (
    <button
      type={type}
      role="menuitem"
      tabIndex={tabIndex}
      className={cn(dropdownMenuItemVariants({ tone: danger ? 'danger' : 'default' }), className)}
      {...rest}
    >
      {children}
    </button>
  );
}

export interface DropdownMenuLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  readonly href: string;
  readonly children: ReactNode;
}

/**
 * An anchor menu item for plain-link contexts. For client-side routers, compose
 * the router's link component with {@link dropdownMenuItemVariants} instead.
 */
export function DropdownMenuLink({
  href,
  className,
  children,
  tabIndex = -1,
  ...rest
}: DropdownMenuLinkProps) {
  return (
    <a
      role="menuitem"
      href={href}
      tabIndex={tabIndex}
      className={cn(dropdownMenuItemVariants(), className)}
      {...rest}
    >
      {children}
    </a>
  );
}

/** A visual separator, typically before destructive actions. */
export function DropdownMenuDivider() {
  return <div className="my-1 h-px bg-border" role="separator" />;
}
