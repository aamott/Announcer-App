import { cva } from 'class-variance-authority';
import type { HTMLAttributes, LiHTMLAttributes, ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export interface ChecklistProps extends HTMLAttributes<HTMLUListElement> {
  readonly children: ReactNode;
}

/** Compact checklist container for readiness and progress flows. */
export function Checklist({ className, children, ...rest }: ChecklistProps) {
  return (
    <ul role="list" className={cn('m-0 flex list-none flex-col gap-3 p-0', className)} {...rest}>
      {children}
    </ul>
  );
}

export type ChecklistItemStatus = 'complete' | 'current' | 'incomplete';

const statusLabels: Record<ChecklistItemStatus, string> = {
  complete: 'Complete',
  current: 'Current',
  incomplete: 'Incomplete',
};

const indicatorVariants = cva(
  `
    mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border text-micro
    font-semibold
  `,
  {
    variants: {
      status: {
        complete: 'border-success bg-success text-success-contrast',
        current: 'border-primary-solid bg-surface text-primary',
        incomplete: 'border-border bg-canvas text-muted',
      },
    },
    defaultVariants: {
      status: 'incomplete',
    },
  },
);

export interface ChecklistItemProps extends Omit<LiHTMLAttributes<HTMLLIElement>, 'title'> {
  readonly status?: ChecklistItemStatus;
  readonly title?: ReactNode;
}

/** Checklist row with non-color status affordances and screen-reader status context. */
export function ChecklistItem({
  status = 'incomplete',
  title,
  className,
  children,
  ...rest
}: ChecklistItemProps) {
  return (
    <li
      className={cn('flex items-start gap-3 text-body text-foreground', className)}
      aria-current={status === 'current' ? 'step' : undefined}
      {...rest}
    >
      <span aria-hidden="true" className={cn(indicatorVariants({ status }))}>
        {status === 'complete' ? '✓' : null}
        {status === 'current' ? '•' : null}
      </span>
      <div className="min-w-0 flex-1">
        <span className="sr-only">{`${statusLabels[status]}: `}</span>
        {title ? <div className="font-semibold">{title}</div> : null}
        {children ? (
          <div className={cn(title ? 'mt-0.5 text-caption text-muted' : undefined)}>{children}</div>
        ) : null}
      </div>
    </li>
  );
}
