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
  const [copied, setCopied] = useState(false);
  const resetTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimeoutRef.current) {
        clearTimeout(resetTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setCopied(false);
  }, [text]);

  const handleClick: MouseEventHandler<HTMLButtonElement> = async (event) => {
    onClick?.(event);
    if (event.defaultPrevented) {
      return;
    }

    if (copyAction) {
      await copyAction(text);
    } else {
      if (!navigator.clipboard) {
        throw new Error('Clipboard API is unavailable in this browsing context.');
      }
      await navigator.clipboard.writeText(text);
    }

    setCopied(true);

    if (resetTimeoutRef.current) {
      clearTimeout(resetTimeoutRef.current);
    }
    if (resetDelay > 0) {
      resetTimeoutRef.current = setTimeout(() => {
        setCopied(false);
        resetTimeoutRef.current = null;
      }, resetDelay);
    }
  };

  return (
    <Button {...rest} variant={variant} onClick={handleClick}>
      <span aria-live="polite" aria-atomic="true">
        {copied ? copiedLabel : children}
      </span>
    </Button>
  );
}
