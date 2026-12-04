import { cva } from 'class-variance-authority';
import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export type BadgeTone = 'neutral' | 'primary' | 'info' | 'success' | 'warning' | 'danger';

const badgeVariants = cva(
  `inline-flex w-fit items-center rounded-control border px-2 py-0.5 text-micro/5 font-semibold`,
  {
    variants: {
      tone: {
        neutral: 'border-border bg-surface text-muted',
        primary: 'border-transparent bg-primary text-primary-contrast',
        info: 'border-transparent bg-info text-info-contrast',
        success: 'border-transparent bg-success text-success-contrast',
        warning: 'border-transparent bg-warning text-warning-contrast',
        danger: 'border-transparent bg-danger text-danger-contrast',
      },
    },
    defaultVariants: {
      tone: 'neutral',
    },
  },
);

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  readonly tone?: BadgeTone;
  readonly children: ReactNode;
}

/** Compact semantic label for type, status, and publish-state metadata. */
export function Badge({ tone = 'neutral', className, children, ...rest }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...rest}>
      {children}
    </span>
  );
}
