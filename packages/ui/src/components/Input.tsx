import type { InputHTMLAttributes } from 'react';
import { controlVariants } from '../variants/controls.js';
import { cn } from '../utils/cn.js';

export type InputProps = InputHTMLAttributes<HTMLInputElement>;

/** Token-driven native text input styling shared across dashboard and admin. */
export function Input({ className, type = 'text', ...rest }: InputProps) {
  return <input type={type} className={cn(controlVariants(), 'h-9 px-3', className)} {...rest} />;
}
