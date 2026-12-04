import { cva } from 'class-variance-authority';
import type { InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '../utils/cn.js';

const switchRootVariants = cva(
  'inline-flex w-fit cursor-pointer items-center gap-2 text-body text-foreground',
  {
    variants: {
      disabled: {
        true: 'cursor-not-allowed opacity-60',
        false: '',
      },
    },
  },
);

export interface SwitchProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'className' | 'children'
> {
  /** Visible label. The wrapping label makes the entire row clickable. */
  readonly label: ReactNode;
  readonly onCheckedChange?: (checked: boolean) => void;
  readonly className?: string;
}

/** Accessible labeled toggle built on a native checkbox, supporting controlled or uncontrolled state. */
export function Switch({
  label,
  checked,
  defaultChecked,
  disabled,
  onChange,
  onCheckedChange,
  className,
  ...rest
}: SwitchProps) {
  return (
    <label className={cn(switchRootVariants({ disabled: Boolean(disabled) }), className)}>
      <span className="relative inline-flex shrink-0">
        <input
          {...rest}
          type="checkbox"
          checked={checked}
          defaultChecked={defaultChecked}
          disabled={disabled}
          className="peer sr-only"
          onChange={(event) => {
            onChange?.(event);
            if (!event.defaultPrevented) {
              onCheckedChange?.(event.target.checked);
            }
          }}
        />
        <span
          aria-hidden="true"
          className="
            block h-6 w-11 rounded-full border border-border bg-surface transition-feedback
            peer-checked:border-primary peer-checked:bg-primary
            peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2
            peer-focus-visible:outline-primary
          "
        />
        <span
          aria-hidden="true"
          className="
            pointer-events-none absolute top-0.5 left-0.5 size-5 rounded-full bg-canvas shadow-card
            transition-transform
            peer-checked:translate-x-5
            motion-reduce:transition-none
          "
        />
      </span>
      <span>{label}</span>
    </label>
  );
}
