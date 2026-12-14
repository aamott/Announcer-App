import { useEffect, useRef, useState } from 'react';
import type { MouseEventHandler, ReactNode } from 'react';
import { Button } from './Button.js';
import type { ButtonProps } from './Button.js';

export interface CopyButtonProps extends Omit<ButtonProps, 'children' | 'onClick' | 'onCopy'> {
  /** Text written to the clipboard or passed to copyAction. */
  readonly text: string;
  /** Optional custom copy implementation for non-standard copy behavior. */
  readonly copyAction?: (text: string) => void | Promise<void>;
  readonly copiedLabel?: ReactNode;
  /** Time in milliseconds before the copied state resets. Use 0 to keep it visible. */
  readonly resetDelay?: number;
  readonly onClick?: MouseEventHandler<HTMLButtonElement>;
  readonly children?: ReactNode;
}

/** Button that copies text and exposes temporary copied feedback through a live region. */
export function CopyButton({
  text,
  copyAction,
  copiedLabel = 'Copied',
  resetDelay = 2000,
  onClick,
  variant = 'secondary',
  children = 'Copy',
  ...rest
}: CopyButtonProps) {
  const [feedback, setFeedback] = useState<'idle' | 'copied' | 'failed'>('idle');
  const resetTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimeoutRef.current) {
        clearTimeout(resetTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setFeedback('idle');
  }, [text]);

  async function copy() {
    try {
      if (copyAction) {
        await copyAction(text);
      } else {
        if (!navigator.clipboard) throw new Error('Clipboard API is unavailable.');
        await navigator.clipboard.writeText(text);
      }
      setFeedback('copied');
    } catch {
      setFeedback('failed');
    }

    if (resetTimeoutRef.current) {
      clearTimeout(resetTimeoutRef.current);
    }
    if (resetDelay > 0) {
      resetTimeoutRef.current = setTimeout(() => {
        setFeedback('idle');
        resetTimeoutRef.current = null;
      }, resetDelay);
    }
  }

  const handleClick: MouseEventHandler<HTMLButtonElement> = (event) => {
    onClick?.(event);
    if (!event.defaultPrevented) void copy();
  };
  const label = { idle: children, copied: copiedLabel, failed: 'Copy failed' }[feedback];

  return (
    <Button {...rest} variant={variant} onClick={handleClick}>
      <span aria-live="polite" aria-atomic="true">
        {label}
      </span>
    </Button>
  );
}
