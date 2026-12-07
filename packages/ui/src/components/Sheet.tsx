/**
 * Sheet primitive (plans/ui-overhaul/pending-ui-primitives-large.md): an
 * edge-to-edge bottom sheet on phones (<768px) that becomes a centered dialog
 * on desktop. Used for mobile filter panels, share flows, and other secondary
 * tasks that should not navigate away from the underlying page.
 *
 * Behavior mirrors the modal dialog contract:
 * - `role="dialog"` with `aria-modal="true"`, labelled by the title.
 * - Focus moves into the sheet on open, is trapped while open, and returns to
 *   the previously focused element (typically the trigger) on close.
 * - Escape and backdrop clicks dismiss via `onClose`.
 *
 * No entrance/exit animation is applied, so `prefers-reduced-motion` is
 * inherently respected.
 */
import { useEffect, useId, useRef } from 'react';
import type { MouseEventHandler, ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export interface SheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
  /** Visible sheet title; also labels the dialog for assistive technology. */
  readonly title: ReactNode;
  /** Optional explanatory copy shown under the title and exposed as the dialog description. */
  readonly description?: ReactNode;
  /** Accessible label for the close button. */
  readonly closeLabel?: string;
  readonly children: ReactNode;
  /**
   * Optional fixed action/meta row pinned below the scrolling body (e.g.
   * Save/Cancel/Delete). Stays reachable while the body scrolls and when the
   * phone keyboard compresses the viewport.
   */
  readonly footer?: ReactNode;
  /** Optional extra class on the panel for width/composition overrides. */
  readonly className?: string | undefined;
}

const FOCUSABLE_SELECTOR = `
  a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled),
  textarea:not(:disabled), [tabindex]:not([tabindex="-1"])
`;

export function Sheet({
  open,
  onClose,
  title,
  description,
  closeLabel = 'Close',
  children,
  footer,
  className,
}: SheetProps) {
  const idBase = useId().replace(/:/g, '');
  const titleId = `${idBase}-sheet-title`;
  const descriptionId = `${idBase}-sheet-description`;
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  // Capture the previously focused element on open and restore it on close, so
  // keyboard users land back on the trigger that opened the sheet.
  useEffect(() => {
    if (!open) return;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      previouslyFocused?.focus();
    };
  }, [open]);

  // Initial focus lands on the sheet's close control: always present, always
  // first in tab order, and a safe target regardless of sheet contents.
  useEffect(() => {
    if (!open) return;
    (closeButtonRef.current ?? panelRef.current)?.focus();
  }, [open]);

  // Escape dismissal and the focus trap listen at the document level because
  // the sheet is modal: while open, key events reaching the document originate
  // from inside the trapped panel.
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;

      const panel = panelRef.current;
      if (!panel) return;

      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;

      if (!panel.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleOverlayClick: MouseEventHandler<HTMLDivElement> = () => {
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-overlay md:items-center md:p-4"
      role="presentation"
      onClick={handleOverlayClick}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          `
            flex max-h-modal w-full flex-col border border-border bg-surface shadow-card
            focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
            max-md:rounded-t-card max-md:border-x-0 max-md:border-b-0
            md:max-w-lg md:rounded-card
          `,
          className,
        )}
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className="
            flex flex-none items-start justify-between gap-3 border-b border-border px-4 py-3
          "
        >
          <div className="min-w-0">
            <h2 id={titleId} className="m-0 text-title font-semibold wrap-anywhere text-foreground">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="m-0 mt-1 text-caption text-muted">
                {description}
              </p>
            ) : null}
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            aria-label={closeLabel}
            className="
              inline-flex size-9 flex-none cursor-pointer items-center justify-center
              rounded-control text-title leading-none text-muted transition-feedback
              hover:bg-surface-hover hover:text-foreground
              focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
            "
            onClick={onClose}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">{children}</div>
        {footer ? (
          <div className="flex-none border-t border-border px-4 py-3 text-micro text-muted">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
