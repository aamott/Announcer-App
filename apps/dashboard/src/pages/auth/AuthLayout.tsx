/**
 * Shared scaffold for the auth screens: a centered, accessible card with the
 * AnnounceIt brand, a heading, optional subtitle, the form body, and a footer
 * (typically cross-links between sign in / sign up / reset). Mobile-first.
 */
import type { ReactNode } from 'react';
import styles from './auth.module.css';

export interface AuthLayoutProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <main className={styles.screen}>
      <section className={styles.card} aria-labelledby="auth-heading">
        <span className={styles.brand}>AnnounceIt</span>
        <div>
          <h1 id="auth-heading" className={styles.heading}>
            {title}
          </h1>
          {subtitle ? <p className={styles.subtitle}>{subtitle}</p> : null}
        </div>
        {children}
        {footer ? <div className={styles.footer}>{footer}</div> : null}
      </section>
    </main>
  );
}
