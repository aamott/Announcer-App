import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { Button } from './Button.js';
import { Dialog } from './Dialog.js';
import { Spinner } from './Spinner.js';

export interface ConfirmDialogProps {
  readonly open: boolean;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly confirmLabel?: ReactNode;
  readonly cancelLabel?: ReactNode;
  /** Uses the danger confirm treatment for irreversible or destructive actions. */
  readonly destructive?: boolean;
  /** Busy confirmation state; disables actions and prevents dismissal. */
  readonly loading?: boolean;
  /** Disables the confirm action without disabling cancellation. */
  readonly disabled?: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/** Confirmation dialog composed from the shared dialog chrome and button variants. */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  disabled = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const idBase = useId().replace(/:/g, '');
  const titleId = `${idBase}-title`;
  const descriptionId = `${idBase}-description`;
  const contentRef = useRef<HTMLDivElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      previouslyFocused?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const initialTarget = loading ? contentRef.current : cancelButtonRef.current;
    initialTarget?.focus();
  }, [loading, open]);

  // Escape-to-cancel and the focus trap listen at the document level because the
  // dialog is modal: focus is trapped inside while open, so key events reaching
  // the document originate from the dialog content. This keeps the container a
  // non-interactive element instead of attaching keyboard handlers to a div.
  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!loading) {
          onCancel();
        }
        return;
      }

      if (event.key !== 'Tab') {
        return;
      }

      const content = contentRef.current;
      if (!content) {
        return;
      }

      const focusableElements = Array.from(
        content.querySelectorAll<HTMLElement>(
          `
            a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled),
            textarea:not(:disabled), [tabindex]:not([tabindex="-1"])
          `,
        ),
      );

      if (focusableElements.length === 0) {
        event.preventDefault();
        content.focus();
        return;
      }

      const firstFocusable = focusableElements[0];
      const lastFocusable = focusableElements[focusableElements.length - 1];
      if (!firstFocusable || !lastFocusable) {
        return;
      }

      if (document.activeElement === content) {
        event.preventDefault();
        (event.shiftKey ? lastFocusable : firstFocusable).focus();
      } else if (event.shiftKey && document.activeElement === firstFocusable) {
        event.preventDefault();
        lastFocusable.focus();
      } else if (!event.shiftKey && document.activeElement === lastFocusable) {
        event.preventDefault();
        firstFocusable.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [loading, onCancel, open]);

  if (!open) {
    return null;
  }

  return (
    <Dialog
      labelledBy={titleId}
      role="alertdialog"
      aria-describedby={description ? descriptionId : undefined}
      onOverlayClick={() => {
        if (!loading) {
          onCancel();
        }
      }}
    >
      <div
        ref={contentRef}
        tabIndex={-1}
        className="
          flex flex-col gap-4
          focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
        "
      >
        <div className="flex flex-col gap-2">
          <h2 id={titleId} className="m-0 text-title font-semibold text-foreground">
            {title}
          </h2>
          {description ? (
            <div id={descriptionId} className="text-body text-muted">
              {description}
            </div>
          ) : null}
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button ref={cancelButtonRef} variant="secondary" disabled={loading} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            disabled={disabled || loading}
            aria-busy={loading || undefined}
            onClick={onConfirm}
          >
            {loading ? <Spinner label="Loading" /> : null}
            <span>{confirmLabel}</span>
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
