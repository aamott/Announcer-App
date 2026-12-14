/**
 * Search + filter chrome for the widgets list (`plan:widgets-table`).
 *
 * Desktop (≥768px): the search field plus `FilterChips` segmented controls for
 * status and embed state. Phone (<768px): search stays visible while filters
 * and sort move into an instant-apply bottom `Sheet` (native radio inputs —
 * no separate Apply commit step; the list behind updates live, which IS the
 * count feedback). Active filters render as removable pills with a clear-all
 * affordance in both presentations, and every control writes to the URL.
 */
import { useState } from 'react';
import { Button, FilterChips, SearchInput, Sheet } from '@announceit/ui';
import type { WidgetListQuery } from './widgetListModel.js';

export interface WidgetFilterBarProps {
  readonly query: WidgetListQuery;
  readonly onQueryChange: (patch: Partial<WidgetListQuery>) => void;
  readonly onClearAll: () => void;
  /** Filtered/unfiltered totals for the result count line. */
  readonly resultCount: number;
  readonly totalCount: number;
  readonly hasActiveFilters: boolean;
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Live' },
  { value: 'draft', label: 'Draft' },
  { value: 'archived', label: 'Archived' },
] as const;

const EMBED_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'verified', label: 'Verified' },
  { value: 'unverified', label: 'Not serving' },
] as const;

const OWNERSHIP_OPTIONS = [
  { value: 'all', label: 'All widgets' },
  { value: 'owned', label: 'Owned' },
  { value: 'shared', label: 'Shared' },
] as const;

const STATUS_PILL_LABEL: Record<string, string> = {
  active: 'Live',
  draft: 'Draft',
  archived: 'Archived',
};

const EMBED_PILL_LABEL: Record<string, string> = {
  verified: 'Verified',
  unverified: 'Not serving',
};

const OWNERSHIP_PILL_LABEL: Record<string, string> = {
  owned: 'Owned',
  shared: 'Shared',
};

export function WidgetFilterBar({
  query,
  onQueryChange,
  onClearAll,
  resultCount,
  totalCount,
  hasActiveFilters,
}: WidgetFilterBarProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  // Count badge on the mobile Filters trigger: active filter facets only —
  // search has its own always-visible field and sort is ordering, not filtering.
  const activeFacetCount =
    (query.status !== 'all' ? 1 : 0) +
    (query.embed !== 'all' ? 1 : 0) +
    (query.ownership !== 'all' ? 1 : 0);
  const activeFacetsSuffix = activeFacetCount > 0 ? `, ${activeFacetCount} active` : '';

  return (
    <>
      {/* Phone: search + filter-sheet trigger */}
      <div className="mb-2 flex flex-col gap-2 md:hidden">
        <SearchInput
          label="Search widgets"
          placeholder="Search widgets…"
          value={query.q}
          onValueChange={(q) => onQueryChange({ q })}
          // Taller touch target on phones (the desktop instance keeps h-9).
          className="h-10"
        />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            aria-label={`Filters${activeFacetsSuffix}`}
            className="
              relative inline-flex h-10 cursor-pointer items-center gap-2 rounded-control border
              border-border bg-surface px-3.5 text-body font-semibold text-foreground
              transition-feedback
              focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
            "
          >
            <svg
              className="size-4 text-muted"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 4.5h14l-5.5 6.5v5l-3 1.5v-6.5z" />
            </svg>
            Filters
            {activeFacetCount > 0 ? (
              <span
                aria-hidden="true"
                className="
                  absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full
                  bg-primary text-micro font-bold text-primary-contrast
                "
              >
                {activeFacetCount}
              </span>
            ) : null}
          </button>
        </div>
      </div>

      {/* Tablet/desktop: search + segmented filter chips */}
      <div className="mb-2 hidden flex-wrap items-center gap-2 md:flex">
        <div className="min-w-56 flex-1">
          <SearchInput
            label="Search widgets"
            placeholder="Search widgets…"
            value={query.q}
            onValueChange={(q) => onQueryChange({ q })}
          />
        </div>
        <FilterChips
          label="Filter by status"
          value={query.status}
          onValueChange={(status) => onQueryChange({ status: status as WidgetListQuery['status'] })}
          options={[...STATUS_OPTIONS]}
        />
        <FilterChips
          label="Filter by embed state"
          value={query.embed}
          onValueChange={(embed) => onQueryChange({ embed: embed as WidgetListQuery['embed'] })}
          options={[...EMBED_OPTIONS]}
        />
        <FilterChips
          label="Filter by ownership"
          value={query.ownership}
          onValueChange={(ownership) =>
            onQueryChange({ ownership: ownership as WidgetListQuery['ownership'] })
          }
          options={[...OWNERSHIP_OPTIONS]}
        />
      </div>

      {/* Active pills: scrollable strip on phone, wrapping row on tablet+.
          Hidden entirely when nothing is narrowing the list. */}
      {hasActiveFilters ? (
        <div
          className="-mx-4 mb-2 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0"
          aria-label="Active filters"
        >
          {query.q.trim() !== '' ? (
            <FilterPill
              label={`Search: “${query.q.trim()}”`}
              removeLabel="Remove search"
              onRemove={() => onQueryChange({ q: '' })}
            />
          ) : null}
          {query.status !== 'all' ? (
            <FilterPill
              label={`Status: ${STATUS_PILL_LABEL[query.status] ?? query.status}`}
              removeLabel="Remove status filter"
              onRemove={() => onQueryChange({ status: 'all' })}
            />
          ) : null}
          {query.embed !== 'all' ? (
            <FilterPill
              label={`Embed: ${EMBED_PILL_LABEL[query.embed] ?? query.embed}`}
              removeLabel="Remove embed filter"
              onRemove={() => onQueryChange({ embed: 'all' })}
            />
          ) : null}
          {query.ownership !== 'all' ? (
            <FilterPill
              label={`Ownership: ${OWNERSHIP_PILL_LABEL[query.ownership] ?? query.ownership}`}
              removeLabel="Remove ownership filter"
              onRemove={() => onQueryChange({ ownership: 'all' })}
            />
          ) : null}
          <button
            type="button"
            onClick={onClearAll}
            className="
              shrink-0 cursor-pointer text-micro font-semibold text-primary underline
              focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
            "
          >
            Clear all
          </button>
          <span className="ml-auto hidden shrink-0 text-caption text-muted md:inline">
            {resultCount} of {totalCount} {totalCount === 1 ? 'widget' : 'widgets'}
          </span>
        </div>
      ) : null}

      {/* Phone count line (the pill strip carries it inline on tablet+). */}
      <p className="mb-3 text-caption text-muted md:hidden">
        {resultCount} of {totalCount} {totalCount === 1 ? 'widget' : 'widgets'}
      </p>

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Filters">
        <FilterRadioGroup
          legend="Status"
          name="status"
          options={[...STATUS_OPTIONS]}
          value={query.status}
          onChange={(status) => onQueryChange({ status: status as WidgetListQuery['status'] })}
        />
        <FilterRadioGroup
          legend="Embed"
          name="embed"
          options={[...EMBED_OPTIONS]}
          value={query.embed}
          onChange={(embed) => onQueryChange({ embed: embed as WidgetListQuery['embed'] })}
        />
        <FilterRadioGroup
          legend="Ownership"
          name="ownership"
          options={[...OWNERSHIP_OPTIONS]}
          value={query.ownership}
          onChange={(ownership) =>
            onQueryChange({ ownership: ownership as WidgetListQuery['ownership'] })
          }
        />
        <FilterRadioGroup
          legend="Sort by"
          name="sort"
          options={[
            { value: 'updated-desc', label: 'Recently updated' },
            { value: 'name-asc', label: 'Name' },
            { value: 'views-desc', label: 'Views' },
          ]}
          value={`${query.sort}-${query.dir}`}
          onChange={(sortChoice) => {
            const [sort, dir] = sortChoice.split('-') as [
              WidgetListQuery['sort'],
              WidgetListQuery['dir'],
            ];
            onQueryChange({ sort, dir });
          }}
        />
        <div className="flex items-center gap-2 border-t border-border pt-3">
          <Button variant="secondary" onClick={onClearAll} disabled={!hasActiveFilters}>
            Clear all
          </Button>
        </div>
      </Sheet>
    </>
  );
}

interface FilterPillProps {
  readonly label: string;
  readonly removeLabel: string;
  readonly onRemove: () => void;
}

/** One removable active-filter pill. */
function FilterPill({ label, removeLabel, onRemove }: FilterPillProps) {
  return (
    <span
      className="
        inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface
        py-0.5 pr-1.5 pl-3 text-micro font-semibold text-foreground
      "
    >
      {label}
      <button
        type="button"
        aria-label={removeLabel}
        onClick={onRemove}
        className="
          flex size-4 cursor-pointer items-center justify-center rounded-full text-muted
          transition-feedback
          hover:text-foreground
          focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
        "
      >
        ✕
      </button>
    </span>
  );
}

interface FilterRadioGroupProps {
  readonly legend: string;
  readonly name: string;
  readonly options: ReadonlyArray<{ readonly value: string; readonly label: string }>;
  readonly value: string;
  readonly onChange: (value: string) => void;
}

/**
 * Native-radio filter group for the instant-apply mobile sheet. Native inputs
 * match the FilterChips radiogroup semantics used for the same filters on
 * desktop and keep the sheet simple, robust, and keyboard/touch correct.
 */
function FilterRadioGroup({ legend, name, options, value, onChange }: FilterRadioGroupProps) {
  return (
    <fieldset>
      <legend className="mb-2 text-micro font-semibold tracking-wider text-muted uppercase">
        {legend}
      </legend>
      <div className="flex flex-col gap-1">
        {options.map((option) => {
          const checked = option.value === value;
          return (
            <label
              key={option.value}
              className={
                checked
                  ? `
                    flex cursor-pointer items-center gap-2.5 rounded-control bg-canvas p-2 text-body
                    font-semibold text-foreground
                  `
                  : `
                    flex cursor-pointer items-center gap-2.5 rounded-control p-2 text-body
                    text-foreground
                  `
              }
            >
              <input
                type="radio"
                name={name}
                checked={checked}
                onChange={() => onChange(option.value)}
                className="size-4 accent-primary"
              />
              {option.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
