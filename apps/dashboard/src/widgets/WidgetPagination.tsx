/**
 * Pagination footer for the widgets list (`plan:widgets-table`).
 *
 * Verdict from plans/ui-overhaul/02-widgets-page.md: paginate at 25 rather
 * than infinite scroll — tables are scanning/comparison interfaces, and the
 * URL can encode position. Controls render only when more than one page
 * exists; the filtered total stays visible regardless. Compact icon buttons on
 * phones, labelled buttons at ≥768px, and an `aria-live` page announcer.
 */
export interface WidgetPaginationProps {
  /** Clamped 1-based page actually rendered. */
  readonly page: number;
  readonly pageCount: number;
  /** Filtered row total across all pages. */
  readonly total: number;
  readonly onPageChange: (page: number) => void;
}

const chevronLeft = 'M12.5 4.5 7 10l5.5 5.5';
const chevronRight = 'M7.5 4.5 13 10l-5.5 5.5';

export function WidgetPagination({ page, pageCount, total, onPageChange }: WidgetPaginationProps) {
  const hasMultiplePages = pageCount > 1;

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
      <span className="hidden text-caption text-muted md:inline">
        {total} {total === 1 ? 'widget' : 'widgets'}
      </span>

      {hasMultiplePages ? (
        <div
          className="flex w-full items-center justify-center gap-1 md:w-auto md:justify-end"
          role="group"
          aria-label="Pagination"
        >
          <PagerButton
            direction="prev"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          />
          <span className="px-2 text-caption text-muted" aria-live="polite">
            Page {page} of {pageCount}
          </span>
          <PagerButton
            direction="next"
            disabled={page >= pageCount}
            onClick={() => onPageChange(page + 1)}
          />
        </div>
      ) : null}
    </div>
  );
}

interface PagerButtonProps {
  readonly direction: 'prev' | 'next';
  readonly disabled: boolean;
  readonly onClick: () => void;
}

function PagerButton({ direction, disabled, onClick }: PagerButtonProps) {
  const isPrev = direction === 'prev';
  const chevron = (
    <svg
      className="size-3.5"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={isPrev ? chevronLeft : chevronRight} />
    </svg>
  );
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={isPrev ? 'Previous page' : 'Next page'}
      onClick={onClick}
      className="
        inline-flex h-8 cursor-pointer items-center gap-1 rounded-control border border-border
        bg-surface px-2.5 text-caption font-semibold text-foreground transition-feedback
        focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
        disabled:cursor-not-allowed disabled:opacity-50
      "
    >
      {isPrev ? chevron : null}
      <span className="hidden md:inline">{isPrev ? 'Prev' : 'Next'}</span>
      {isPrev ? null : chevron}
    </button>
  );
}
