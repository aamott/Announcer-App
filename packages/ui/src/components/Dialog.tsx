import { cva } from 'class-variance-authority';
import type { HTMLAttributes, MouseEventHandler, ReactNode } from 'react';
import { cn } from '../utils/cn.js';

const overlayVariants = cva('fixed inset-0 z-50 flex justify-center bg-overlay', {
  variants: {
    size: {
      modal: `items-end p-4 sm:items-center`,
      full: `items-center p-4 max-sm:p-0`,
    },
  },
});

const panelVariants = cva('flex w-full flex-col bg-canvas shadow-card', {
  variants: {
    size: {
      modal: 'max-h-modal max-w-lg gap-4 overflow-y-auto rounded-card border border-border p-6',
      full: `
        h-full max-h-full max-w-designer overflow-hidden rounded-card
        max-sm:max-w-none max-sm:rounded-none
      `,
    },
  },
  defaultVariants: {
    size: 'modal',
  },
});

export type DialogSize = 'modal' | 'full';

export interface DialogProps extends HTMLAttributes<HTMLDivElement> {
  /** ID of the element that labels the dialog. */
  readonly labelledBy: string;
  readonly size?: DialogSize;
  /** Optional overlay click handler; panel clicks never propagate to it. */
  readonly onOverlayClick?: MouseEventHandler<HTMLDivElement>;
  readonly overlayClassName?: string;
  readonly children: ReactNode;
}

/** Shared accessible modal overlay/panel chrome. Behavior such as focus trapping stays local. */
export function Dialog({
  labelledBy,
  size = 'modal',
  onOverlayClick,
  overlayClassName,
  className,
  onClick,
  children,
  ...rest
}: DialogProps) {
  return (
    <div
      className={cn(overlayVariants({ size }), overlayClassName)}
      role="presentation"
      onClick={onOverlayClick}
    >
      <div
        className={cn(panelVariants({ size }), className)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onClick={(event) => {
          event.stopPropagation();
          onClick?.(event);
        }}
        {...rest}
      >
        {children}
      </div>
    </div>
  );
}
