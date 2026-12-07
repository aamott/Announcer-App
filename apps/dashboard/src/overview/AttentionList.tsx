/**
 * Needs-attention triage list for the established-account Overview
 * (visual spec: mockup/overview-established.html, mockup/overview-mobile.html).
 *
 * A single card of severity-iconed rows, highest visitor impact first, capped
 * at {@link ATTENTION_VISIBLE_LIMIT} visible items — lower-priority items
 * collapse into an overflow count rather than pushing content down the page.
 * Presentational: items arrive pre-derived from `attention.ts`.
 */
import { Link } from 'react-router-dom';
import { cn } from '@announceit/ui';
import {
  ATTENTION_VISIBLE_LIMIT,
  type AttentionItem,
  type AttentionSeverity,
} from './attention.js';

const severityIcon: Record<
  AttentionSeverity,
  { readonly glyph: string; readonly classes: string }
> = {
  warning: {
    glyph: '!',
    classes: 'bg-warning text-warning-contrast',
  },
  info: {
    glyph: 'i',
    classes: 'border border-border bg-canvas text-info',
  },
  neutral: {
    glyph: '○',
    classes: 'border border-border bg-canvas text-muted',
  },
};

const actionClasses = cn(
  'inline-flex items-center justify-center rounded-control px-3 py-1.5 text-caption font-semibold',
  'transition-feedback',
  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary',
);

export interface AttentionListProps {
  readonly items: readonly AttentionItem[];
}

export function AttentionList({ items }: AttentionListProps) {
  const visible = items.slice(0, ATTENTION_VISIBLE_LIMIT);
  const overflowCount = items.length - visible.length;

  return (
    <section aria-labelledby="attention-title">
      <div className="mb-3 flex items-center gap-2">
        <h2 id="attention-title" className="m-0 text-title font-semibold text-foreground">
          Needs attention
        </h2>
        <span
          className="
            inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-danger px-2
            text-micro font-semibold text-danger-contrast
          "
        >
          {items.length}
        </span>
      </div>

      <div className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
        {visible.map((item, index) => {
          const icon = severityIcon[item.severity];
          return (
            <div
              key={item.id}
              className={cn(
                'grid grid-cols-attention-row items-start gap-x-3 gap-y-2 p-4',
                'md:grid-cols-setup-header md:items-center md:gap-4',
                index < visible.length - 1 || overflowCount > 0 ? 'border-b border-border' : '',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-9 items-center justify-center rounded-full text-body font-bold',
                  icon.classes,
                )}
              >
                {icon.glyph}
              </span>
              <div className="min-w-0">
                <h3 className="m-0 text-body font-semibold text-foreground">{item.title}</h3>
                <p className="m-0 mt-1 text-caption text-muted">{item.body}</p>
              </div>
              {item.actions.length > 0 ? (
                <div
                  className="
                    col-span-2 flex flex-wrap items-center gap-2
                    md:col-span-1 md:justify-end
                  "
                >
                  {item.actions.map((action) => (
                    <Link
                      key={action.label}
                      to={action.href}
                      className={cn(
                        actionClasses,
                        action.primary
                          ? 'bg-primary text-primary-contrast'
                          : 'border border-border bg-canvas text-foreground',
                      )}
                    >
                      {action.label}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
        {overflowCount > 0 ? (
          <p className="m-0 px-4 py-2.5 text-caption text-muted">
            +{overflowCount} more {overflowCount === 1 ? 'item' : 'items'} — lower-priority work
            surfaces as you resolve these.
          </p>
        ) : null}
      </div>
    </section>
  );
}
