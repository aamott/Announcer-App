/**
 * Two-step inline confirmation for destructive actions (WP-07).
 *
 * Replaces a native `window.confirm` with an accessible, testable inline prompt:
 * the first click reveals a question plus Confirm/Cancel. This is the shared
 * Phase 1 "destructive action confirmation" feedback pattern.
 */
import { useState } from 'react';
import { Button, type ButtonVariant } from '@announceit/ui';

export interface ConfirmButtonProps {
  /** Label for the initial trigger button. */
  readonly label: string;
  /** Question shown while awaiting confirmation. */
  readonly question: string;
  /** Label for the confirming button (defaults to "Confirm"). */
  readonly confirmLabel?: string;
  readonly onConfirm: () => void;
  readonly disabled?: boolean;
  /** Variant for both the trigger and the confirm button. */
  readonly variant?: ButtonVariant;
}

export function ConfirmButton({
  label,
  question,
  confirmLabel = 'Confirm',
  onConfirm,
  disabled = false,
  variant = 'danger',
}: ConfirmButtonProps) {
  const [armed, setArmed] = useState(false);

  if (!armed) {
    return (
      <Button variant={variant} disabled={disabled} onClick={() => setArmed(true)}>
        {label}
      </Button>
    );
  }

  return (
    <div
      className="flex flex-col gap-2 rounded-control border border-danger bg-surface p-3"
      role="group"
      aria-label={label}
    >
      <span className="text-caption text-foreground">{question}</span>
      <div className="flex flex-wrap gap-2">
        <Button
          variant={variant}
          disabled={disabled}
          onClick={() => {
            onConfirm();
            setArmed(false);
          }}
        >
          {confirmLabel}
        </Button>
        <Button variant="secondary" disabled={disabled} onClick={() => setArmed(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
