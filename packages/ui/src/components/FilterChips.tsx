import { cva } from 'class-variance-authority';
import { useId } from 'react';
import type { ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export interface FilterChipOption {
  readonly value: string;
  readonly label: ReactNode;
  readonly disabled?: boolean;
}

export interface FilterChipsProps {
  readonly options: ReadonlyArray<FilterChipOption>;
  /** Currently active chip value. Exactly one chip is always active. */
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  /** Accessible name for the chip group, e.g. "Status" or "Range". */
  readonly label: string;
  readonly className?: string;
}

const chipVariants = cva(
  `
    cursor-pointer rounded-control border px-3 py-1.5 text-caption transition-feedback
    peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1
    peer-focus-visible:outline-primary
    peer-disabled:cursor-not-allowed peer-disabled:opacity-50
  `,
  {
    variants: {
      active: {
        // Tinted-surface treatment (subtle + border + text slots) plus a weight
        // change, so the active chip never relies on color alone.
        true: 'border-primary bg-primary-subtle font-semibold text-primary',
        false: 'border-transparent font-medium text-muted hover:text-foreground',
      },
    },
  },
);

/**
 * Segmented filter control for mutually exclusive choices (exactly one active).
 *
 * Implemented as native same-name radio inputs with visually hidden inputs and
 * styled labels — NOT a scripted roving-tabindex radiogroup. The browser then
 * provides the correct radio-group contract for free: the group is a single
 * Tab stop, arrow keys move focus AND selection together (skipping disabled
 * inputs), and screen readers announce position-in-set. This matches the
 * native radios used for these same filters inside the mobile filter sheet,
 * and there is no custom keyboard machinery to get wrong.
 *
 * @example
 * ```tsx
 * <FilterChips
 *   label="Range"
 *   value={range}
 *   onValueChange={setRange}
 *   options={[
 *     { value: '7d', label: '7D' },
 *     { value: '30d', label: '30D' },
 *     { value: 'month', label: 'Month' },
 *     { value: 'all', label: 'All' },
 *   ]}
 * />
 * ```
 */
export function FilterChips({ options, value, onValueChange, label, className }: FilterChipsProps) {
  const groupName = `fc-${useId().replace(/:/g, '')}`;

  return (
    <fieldset
      aria-label={label}
      className={cn(
        'm-0 inline-flex flex-wrap rounded-control border border-border bg-surface p-0.5',
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <label key={option.value} className="inline-flex">
            <input
              type="radio"
              name={groupName}
              value={option.value}
              checked={active}
              disabled={option.disabled}
              className="peer sr-only"
              onChange={() => {
                if (!active) {
                  onValueChange(option.value);
                }
              }}
            />
            <span className={chipVariants({ active })}>{option.label}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
