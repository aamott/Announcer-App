import { cva } from 'class-variance-authority';
import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export type AlertBannerTone = 'info' | 'success' | 'warning' | 'danger';

const alertBannerVariants = cva(
  'flex items-start gap-3 rounded-card border bg-surface px-4 py-3 text-caption text-foreground',
  {
    variants: {
      tone: {
        info: 'border-info',
        success: 'border-success',
        warning: 'border-warning',
        danger: 'border-danger',
      },
    },
    defaultVariants: {
      tone: 'info',
    },
  },
);

const alertIndicatorVariants = cva('mt-1.5 size-2.5 shrink-0 rounded-full', {
  variants: {
    tone: {
      info: 'bg-info',
      success: 'bg-success',
      warning: 'bg-warning',
      danger: 'bg-danger',
    },
  },
  defaultVariants: {
    tone: 'info',
  },
});

export interface AlertBannerProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  readonly tone?: AlertBannerTone;
  readonly title?: ReactNode;
  readonly children: ReactNode;
}

/** Inline feedback banner. Urgent tones use alert semantics; passive tones use status semantics. */
export function AlertBanner({
  tone = 'info',
  title,
  className,
  children,
  ...rest
}: AlertBannerProps) {
  const urgent = tone === 'warning' || tone === 'danger';

  return (
    <div
      {...rest}
      className={cn(alertBannerVariants({ tone }), className)}
      role={urgent ? 'alert' : 'status'}
    >
      <span aria-hidden="true" className={cn(alertIndicatorVariants({ tone }))} />
      <div className="min-w-0 flex-1">
        {title ? <div className="font-semibold">{title}</div> : null}
        <div className={cn(title ? 'mt-0.5' : undefined)}>{children}</div>
      </div>
    </div>
  );
}
