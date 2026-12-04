/**
 * Shared scaffold for the auth screens: a centered, accessible card with the
 * AnnounceIt brand, a heading, optional subtitle, the form body, and a footer
 * (typically cross-links between sign in / sign up / reset). Mobile-first.
 *
 * Also exports the shared auth-form class constants ({@link authClasses}) and
 * the {@link AuthDivider} so every auth screen stays visually consistent.
 */
import type { ReactNode } from 'react';

/** Shared class strings for the auth screens (form layout, labels, links). */
export const authClasses = {
  form: 'flex flex-col gap-3',
  field: 'flex flex-col gap-1',
  label: 'text-caption font-semibold',
  hint: 'text-caption text-muted',
  link: 'font-semibold text-primary hover:underline',
} as const;

/** Horizontal rule with centered text, used between alternative auth actions. */
export function AuthDivider({ children }: { readonly children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-caption text-muted">
      <span className="h-px flex-1 bg-border" aria-hidden="true" />
      {children}
      <span className="h-px flex-1 bg-border" aria-hidden="true" />
    </div>
  );
}

export interface AuthLayoutProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-4 py-6">
      <section
        className="
          flex w-full max-w-md flex-col gap-4 rounded-card border border-border bg-canvas p-6
          shadow-card
        "
        aria-labelledby="auth-heading"
      >
        <span className="text-title font-bold text-primary">AnnounceIt</span>
        <div>
          <h1 id="auth-heading" className="text-heading">
            {title}
          </h1>
          {subtitle ? <p className="text-caption text-muted">{subtitle}</p> : null}
        </div>
        {children}
        {footer ? (
          <div className="flex flex-col gap-2 text-center text-caption text-muted">{footer}</div>
        ) : null}
      </section>
    </main>
  );
}
