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
  form: 'flex min-w-0 flex-col gap-4',
  field: 'flex flex-col gap-1.5',
  label: 'text-caption font-semibold text-foreground',
  hint: 'text-caption text-muted',
  link: 'font-semibold text-primary underline hover:text-primary-hover',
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
  readonly subtitle?: ReactNode;
  /** Optional symbolic visual above the heading (currently verify-email only). */
  readonly visual?: ReactNode;
  /** One-line product promise shown under the wordmark (signup only). */
  readonly promise?: string;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
}

export function AuthLayout({
  title,
  subtitle,
  visual,
  promise,
  children,
  footer,
}: AuthLayoutProps) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center justify-center gap-2">
            <span
              aria-hidden="true"
              className="
                flex size-9 items-center justify-center rounded-control bg-primary text-title
                font-bold text-primary-contrast
              "
            >
              A
            </span>
            <span className="text-heading font-semibold text-foreground">AnnounceIt</span>
          </div>
          {promise ? <p className="mt-2 text-body text-muted">{promise}</p> : null}
        </div>

        <section
          className="mt-6 rounded-card border border-border bg-surface p-6 shadow-card sm:p-8"
          aria-labelledby="auth-heading"
        >
          {visual ? <div className="mb-4">{visual}</div> : null}
          <h1 id="auth-heading" className="text-title font-semibold text-foreground">
            {title}
          </h1>
          {subtitle ? <p className="mt-1 text-caption text-muted">{subtitle}</p> : null}
          <div className="mt-5 flex flex-col gap-4">{children}</div>
          {footer ? (
            <div className="mt-5 flex flex-col gap-2 text-center text-caption text-muted">
              {footer}
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}
