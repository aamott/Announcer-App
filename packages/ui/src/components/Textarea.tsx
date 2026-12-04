import type { TextareaHTMLAttributes } from 'react';
import { controlVariants } from '../variants/controls.js';
import { cn } from '../utils/cn.js';

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

/** Token-driven native textarea styling shared across dashboard and admin. */
export function Textarea({ className, ...rest }: TextareaProps) {
  return <textarea className={cn(controlVariants(), 'min-h-24 px-3 py-2', className)} {...rest} />;
}
