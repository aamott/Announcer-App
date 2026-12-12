/**
 * UsageMeter (plans/ui-overhaul/pending-ui-primitives-large.md): a labelled
 * meter for included-use/cap displays such as "48,912 of 100,000 views used".
 *
 * Accessibility contract:
 * - Real `role="progressbar"` with `aria-valuemin`/`max`/`now` and a
 *   human-readable `aria-valuetext` percentage.
 * - The visible label names the meter via `aria-labelledby`; the state is
 *   never conveyed by color alone — the percentage is always visible and the
 *   warning/danger states also tint the percentage text.
 *
 * Color states derive from the consumption ratio using the five-slot semantic
 * tokens: healthy (primary fill), warning near the cap (warning fill), and
 * danger at or over the cap (danger fill). Pass `state` to override the
 * derivation when billing logic knows better (e.g. a hard spending cap).
 */
import { cva } from 'class-variance-authority';
import { useId } from 'react';
import type { ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export type UsageMeterState = 'healthy' | 'warning' | 'danger';

const fillVariants = cva('h-full rounded-full', {
  variants: {
    state: {
      healthy: 'bg-primary',
      warning: 'bg-warning',
      danger: 'bg-danger',
    },
  },
});

const percentVariants = cva('font-semibold tabular-nums', {
  variants: {
    state: {
      healthy: 'text-foreground',
      warning: 'text-warning',
      danger: 'text-danger',
    },
  },
});

export interface UsageMeterProps {
  /** Amount consumed (e.g. billable views this period). */
  readonly value: number;
  /** Included allowance or cap. Values at or above this read as the danger state. */
  readonly max: number;
  /** Visible label naming what is metered, e.g. "Included allowance — 100,000 views/mo". */
  readonly label: ReactNode;
  /** Optional supporting line under the bar, e.g. "48,912 used · 51,088 remaining". */
  readonly description?: ReactNode;
  /** Ratio (0–1) at which the warning state starts. Defaults to 0.8. */
  readonly warningAt?: number;
  /** Overrides the ratio-derived state. */
  readonly state?: UsageMeterState;
  readonly className?: string | undefined;
}

function ratioOf(value: number, max: number): number {
  if (max <= 0) {
    return value > 0 ? 1 : 0;
  }
  return value / max;
}

export function deriveUsageMeterState(ratio: number, warningAt: number): UsageMeterState {
  if (ratio >= 1) return 'danger';
  if (ratio >= warningAt) return 'warning';
  return 'healthy';
}

export function UsageMeter({
  value,
  max,
  label,
  description,
  warningAt = 0.8,
  state,
  className,
}: UsageMeterProps) {
  const labelId = useId();
  const ratio = ratioOf(value, max);
  const percent = Math.round(ratio * 100);
  const clampedPercent = Math.min(Math.max(percent, 0), 100);
  const resolvedState = state ?? deriveUsageMeterState(ratio, warningAt);
  const ariaMax = Math.max(max, 1);
  const ariaNow = Math.min(Math.max(value, 0), ariaMax);

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-3 text-caption">
        <span id={labelId} className="text-muted">
          {label}
        </span>
        <span className={percentVariants({ state: resolvedState })}>{percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={ariaMax}
        aria-valuenow={ariaNow}
        aria-valuetext={`${percent}% used`}
        aria-labelledby={labelId}
        className="h-2.5 w-full overflow-hidden rounded-full bg-border"
      >
        <div
          className={fillVariants({ state: resolvedState })}
          style={{ width: `${clampedPercent}%` }}
        />
      </div>
      {description ? <div className="text-caption text-muted">{description}</div> : null}
    </div>
  );
}
