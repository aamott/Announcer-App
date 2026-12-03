import type { ReactNode } from 'react';

export interface EmptyStateProps {
  readonly title: string;
  readonly description?: string;
  /** Optional primary action (e.g. a Button) guiding the next step. */
  readonly action?: ReactNode;
}

/**
 * Shared empty-state block. Every major Phase 1 surface defines one of these
 * (no widgets, no announcements, no analytics, no collaborators, no alerts).
 */
export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div
      className="
        flex flex-col items-center gap-3 rounded-card border border-dashed border-border bg-surface
        px-4 py-8 text-center text-muted
      "
      role="status"
    >
      <h2 className="m-0 text-title text-foreground">{title}</h2>
      {description ? <p className="m-0 max-w-copy">{description}</p> : null}
      {action}
    </div>
  );
}
