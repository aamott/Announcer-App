import { cva } from 'class-variance-authority';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export type ButtonVariant = 'primary' | 'secondary' | 'danger';

const buttonVariants = cva(
  `
    inline-flex cursor-pointer items-center justify-center gap-2 rounded-card border
    border-transparent px-4 py-2 font-semibold transition-feedback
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
}

/** Shared button with token-driven, accessible variants. */
export function Button({
  variant = 'primary',
  fullWidth = false,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button type={type} className={cn(buttonVariants({ variant, fullWidth }), className)} {...rest}>
      {children}
    </button>
  );
}
