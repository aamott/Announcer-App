import { cva } from 'class-variance-authority';
import type { ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export type StatusTone = 'info' | 'success' | 'warning' | 'error';

const statusMessageVariants = cva(
  `flex items-start gap-2 rounded-card border border-border px-4 py-3 text-caption`,
  {
    variants: {
      tone: {
        info: 'bg-surface text-foreground',
        success: 'border-success text-success',
        warning: 'border-warning text-warning',
        error: 'border-danger text-danger',
      },
    },
    defaultVariants: {
      tone: 'info',
    },
  },
);

export interface StatusMessageProps {
  readonly tone?: StatusTone;
  readonly children: ReactNode;
}

/** Consistent feedback block for loading/error/success/permission states. */
export function StatusMessage({ tone = 'info', children }: StatusMessageProps) {
  return (
    <div
      className={cn(statusMessageVariants({ tone }))}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      {children}
    </div>
  );
}
