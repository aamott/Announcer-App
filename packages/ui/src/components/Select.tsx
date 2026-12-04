import type { SelectHTMLAttributes } from 'react';
import { controlVariants } from '../variants/controls.js';
import { cn } from '../utils/cn.js';

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

/** Token-driven native select styling shared across dashboard and admin. */
export function Select({ className, children, ...rest }: SelectProps) {
  return (
    <select className={cn(controlVariants(), 'h-9 px-3', className)} {...rest}>
      {children}
    </select>
  );
}
