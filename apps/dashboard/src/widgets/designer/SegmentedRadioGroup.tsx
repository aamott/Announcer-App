/**
 * Small segmented control used by the designer's mode, device-width, and
 * page-context switchers.
 *
 * Implemented as native same-name radio inputs with visually hidden inputs and
 * styled labels — NOT a scripted roving-tabindex radiogroup. The browser then
 * provides the correct radio-group contract for free: the group is a single
 * Tab stop, arrow keys move focus AND selection together, and screen readers
 * announce position-in-set. There is no custom keyboard machinery to get
 * wrong. Same construction as the FilterChips primitive.
 */
import { useId } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@announceit/ui';

interface SegmentedRadioOption<T extends string> {
  readonly value: T;
  readonly label: ReactNode;
  readonly ariaLabel?: string;
}

export interface SegmentedRadioGroupProps<T extends string> {
  readonly ariaLabel: string;
  readonly value: T;
  readonly options: readonly SegmentedRadioOption<T>[];
  readonly onChange: (value: T) => void;
  readonly className?: string | undefined;
  /** Compact controls are used in dense toolbars. */
  readonly compact?: boolean;
}

export function SegmentedRadioGroup<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
  className,
  compact = false,
}: SegmentedRadioGroupProps<T>) {
  const groupName = `srg-${useId().replace(/:/g, '')}`;

  return (
    <fieldset
      aria-label={ariaLabel}
      className={cn(
        'm-0 inline-flex shrink-0 rounded-control border border-border bg-canvas p-0.5 text-micro',
        compact && 'h-7 items-center',
        className,
      )}
    >
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <label key={option.value} className={cn('inline-flex', compact && 'h-full')}>
            <input
              type="radio"
              name={groupName}
              value={option.value}
              checked={checked}
              aria-label={option.ariaLabel}
              className="peer sr-only"
              onChange={() => {
                if (!checked) onChange(option.value);
              }}
            />
            <span
              className={cn(
                `
                  flex cursor-pointer items-center gap-1.5 rounded-control font-semibold
                  transition-feedback
                  peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1
                  peer-focus-visible:outline-primary
                `,
                compact ? 'h-full px-1.5' : 'px-2.5 py-1',
                checked ? 'bg-primary text-primary-contrast' : 'text-muted hover:text-foreground',
              )}
            >
              {option.label}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
