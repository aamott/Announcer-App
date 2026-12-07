/**
 * Small segmented radiogroup used by the designer's mode, device-width, and
 * page-context switchers. It implements the expected keyboard contract in one
 * place: Arrow keys move selection cyclically, Home/End jump to the edges, and
 * only the checked control participates in the tab order (roving tabindex).
 */
import type { KeyboardEvent, ReactNode } from 'react';
import { cn } from '@announceit/ui';

export interface SegmentedRadioOption<T extends string> {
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
  function moveSelection(event: KeyboardEvent<HTMLDivElement>): void {
    const key = event.key;
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(key)) {
      return;
    }
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]'),
    );
    if (buttons.length === 0) return;
    const currentIndex = buttons.findIndex((button) => button === document.activeElement);
    const selectedIndex = Math.max(
      0,
      options.findIndex((option) => option.value === value),
    );
    const fromIndex = currentIndex >= 0 ? currentIndex : selectedIndex;
    let nextIndex = fromIndex;
    if (key === 'Home') nextIndex = 0;
    else if (key === 'End') nextIndex = options.length - 1;
    else {
      const delta = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
      nextIndex = (fromIndex + delta + options.length) % options.length;
    }
    const next = options[nextIndex];
    const button = buttons[nextIndex];
    if (!next || !button) return;
    event.preventDefault();
    button.focus();
    onChange(next.value);
  }

  return (
    <div
      className={cn(
        'inline-flex shrink-0 rounded-control border border-border bg-canvas p-0.5',
        className,
      )}
      role="radiogroup"
      aria-label={ariaLabel}
      onKeyDown={moveSelection}
    >
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={option.ariaLabel}
            tabIndex={checked ? 0 : -1}
            className={cn(
              `
                flex cursor-pointer items-center gap-1.5 rounded-control font-semibold
                transition-feedback
                focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
              `,
              compact ? 'px-2 py-1 text-micro' : 'px-2.5 py-1 text-micro',
              checked ? 'bg-primary text-primary-contrast' : 'text-muted hover:text-foreground',
            )}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
