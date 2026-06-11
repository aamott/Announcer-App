import type { ReactNode } from 'react';
import styles from './Page.module.css';

export interface PageProps {
  readonly title: string;
  readonly subtitle?: string;
  /** Optional header action(s), e.g. a primary "Create" button. */
  readonly actions?: ReactNode;
  readonly children: ReactNode;
}

/** Consistent page scaffold: title row + body. Reused by every route. */
export function Page({ title, subtitle, actions, children }: PageProps) {
  return (
    <section>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>{title}</h1>
          {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
        </div>
        {actions ? <div>{actions}</div> : null}
      </div>
      <div className={styles.body}>{children}</div>
    </section>
  );
}
