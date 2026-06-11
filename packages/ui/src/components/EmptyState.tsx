import type { ReactNode } from 'react';
import styles from './EmptyState.module.css';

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
    <div className={styles.empty} role="status">
      <h2 className={styles.title}>{title}</h2>
      {description ? <p className={styles.description}>{description}</p> : null}
      {action}
    </div>
  );
}
