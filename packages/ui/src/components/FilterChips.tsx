import { cva } from 'class-variance-authority';
import { useId } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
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
    focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
    disabled:cursor-not-allowed disabled:opacity-50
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
 * Semantics: this is a `radiogroup` of `radio` buttons with roving tabindex,
 * NOT a group of `aria-pressed` toggle buttons. Rationale: chips are mutually
 * exclusive with exactly one active value — the radio-group contract announces
 * position-in-set and gives a single Tab stop for the whole group, matching
 * the native radio inputs used for these same filters inside the mobile
 * filter sheet. `aria-pressed` toggle buttons would each be a Tab stop and
 * imply independent on/off state, which is the wrong model here.
 *
 * Keyboard behavior follows the WAI-ARIA radio-group pattern: the group is
 * one Tab stop (the active chip, or the first enabled chip as fallback);
 * Arrow keys (both axes), Home, and End move focus AND selection together,
 * wrapping around and skipping disabled chips.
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
  const groupId = useId().replace(/:/g, '');
  const chipDomId = (chipValue: string) => `fc-${groupId}-${encodeURIComponent(chipValue)}`;

  // The active chip is the Tab stop; if it is disabled or absent, fall back to
  // the first enabled chip so the group stays keyboard-reachable.
  const tabStopValue =
    options.find((option) => option.value === value && !option.disabled)?.value ??
    options.find((option) => !option.disabled)?.value;

  const moveSelection = (fromIndex: number, delta: number | 'home' | 'end') => {
    const enabledIndexes = options
      .map((option, index) => (option.disabled ? -1 : index))
      .filter((index) => index !== -1);
    if (enabledIndexes.length === 0) {
      return;
    }

    let nextIndex: number;
    if (delta === 'home') {
      nextIndex = enabledIndexes[0] ?? 0;
    } else if (delta === 'end') {
      nextIndex = enabledIndexes[enabledIndexes.length - 1] ?? 0;
    } else {
      const position = enabledIndexes.indexOf(fromIndex);
      const nextPosition =
        position === -1 ? 0 : (position + delta + enabledIndexes.length) % enabledIndexes.length;
      nextIndex = enabledIndexes[nextPosition] ?? 0;
    }

    const next = options[nextIndex];
    if (!next || next.value === value) {
      return;
    }
    onValueChange(next.value);
    // Focus follows selection per the radio-group pattern. All chips stay
    // mounted (only tabindex/aria-checked change), so focus moves synchronously.
    document.getElementById(chipDomId(next.value))?.focus();
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const keyDelta: Record<string, number | 'home' | 'end'> = {
      ArrowRight: 1,
      ArrowDown: 1,
      ArrowLeft: -1,
      ArrowUp: -1,
      Home: 'home',
      End: 'end',
    };
    const delta = keyDelta[event.key];
    if (delta === undefined) {
      return;
    }
    event.preventDefault();
    const fromIndex = options.findIndex(
      (option) =>
        document.activeElement instanceof HTMLElement &&
        document.activeElement.id === chipDomId(option.value),
    );
    moveSelection(fromIndex, delta);
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        'inline-flex flex-wrap rounded-control border border-border bg-surface p-0.5',
        className,
      )}
      onKeyDown={handleKeyDown}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            id={chipDomId(option.value)}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={option.disabled}
            tabIndex={option.value === tabStopValue ? 0 : -1}
            className={chipVariants({ active })}
            onClick={() => {
              if (!active) {
                onValueChange(option.value);
              }
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
