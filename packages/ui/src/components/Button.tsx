import { cva } from 'class-variance-authority';
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { cn } from '../utils/cn.js';

export type ButtonVariant = 'primary' | 'secondary' | 'danger';

export const buttonVariants = cva(
  `
    inline-flex cursor-pointer items-center justify-center gap-2 rounded-card border
    border-transparent px-4 py-2 font-semibold transition-feedback
    focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
    disabled:cursor-not-allowed disabled:opacity-50
  `,
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-contrast',
        secondary: 'border-border bg-surface text-foreground',
        danger: 'bg-danger text-danger-contrast',
      },
      fullWidth: {
        true: 'w-full',
        false: '',
      },
    },
    defaultVariants: {
      variant: 'primary',
      fullWidth: false,
    },
  },
);

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ButtonVariant;
  readonly fullWidth?: boolean;
  readonly children: ReactNode;
  readonly ref?: Ref<HTMLButtonElement> | undefined;
}

/** Shared button with token-driven, accessible variants. */
export function Button({
  variant = 'primary',
  fullWidth = false,
  className,
  children,
  type = 'button',
  ref,
  ...rest
}: ButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, fullWidth }), className)}
      {...rest}
    >
      {children}
    </button>
  );
}
