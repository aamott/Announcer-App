import { cva } from 'class-variance-authority';

/** Shared visual treatment for native form controls. */
export const controlVariants = cva(
  `
    w-full rounded-control border border-border bg-canvas text-body text-foreground
    transition-feedback
    placeholder:text-muted
    focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
    disabled:cursor-not-allowed disabled:opacity-60
    aria-invalid:border-danger
  `,
);
