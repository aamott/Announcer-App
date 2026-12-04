import { cva } from 'class-variance-authority';

/** Shared surface treatment for product cards without imposing a wrapper component. */
export const cardVariants = cva('rounded-card border border-border bg-surface p-4');
