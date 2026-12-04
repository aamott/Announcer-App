import type { ReactNode } from 'react';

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
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-heading">{title}</h1>
          {subtitle ? <p className="mt-1 text-caption text-muted">{subtitle}</p> : null}
        </div>
        {actions ? <div>{actions}</div> : null}
      </div>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}
