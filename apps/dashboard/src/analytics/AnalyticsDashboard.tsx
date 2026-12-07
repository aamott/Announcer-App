/**
 * Account analytics report view (reworked for
 * plan:billing-analytics-account-refresh).
 *
 * Renders the fixed-range report computed by `computeRangeReport`:
 * summary stat cards, a dependency-free CSS bar visualization with an
 * accessible data-table disclosure, and a per-widget comparison (real table at
 * >=768px, stacked rows on phones).
 *
 * Honesty contract (plans/ui-overhaul/06-billing-account-analytics.md):
 * - No charting library: bars are plain token-driven divs, decorative only
 *   (`aria-hidden`); the disclosure table is the accessible equivalent.
 * - Binning is exact whole-day aggregation — never interpolation — so grouped
 *   bars stay truthful. Zero-view days render as zero-height slots.
 * - No fake precision: peak day renders only when a day actually has views.
 * - The data is INFORMATIONAL; the standing footnote says Stripe is the
 *   billing source of truth and that shared widgets mean these figures do not
 *   reconcile exactly with Billing.
 */
import { Link } from 'react-router-dom';
import { Table, type TableColumn } from '@announceit/ui';
import type { AnalyticsReport, ViewsBin, WidgetRangeViews } from './metrics.js';
import { binDaily, formatDayLabel, formatViews, rangeColumnLabel, rangeLabel } from './metrics.js';
import { MetricCard } from './MetricCard.js';

export interface AnalyticsDashboardProps {
  readonly report: AnalyticsReport;
}

/** Presentation budgets per breakpoint (mockup analytics-desktop/mobile). */
const PHONE_MAX_BARS = 10;
const TABLET_MAX_BARS = 15;
const DESKTOP_MAX_BARS = 30;

/** Describes the binning for the small "N grouped bars" caption. */
function binningNote(bins: readonly ViewsBin[]): string {
  const dayCount = bins[0]?.dayCount ?? 1;
  if (dayCount <= 1) return `${bins.length} daily bars`;
  return `${bins.length} grouped bars · ${dayCount} days each`;
}

/** One responsive bar set; decorative — the disclosure table is the equivalent. */
function BarSet({
  bins,
  gapClass,
}: {
  readonly bins: readonly ViewsBin[];
  readonly gapClass: string;
}) {
  const maxViews = bins.reduce((max, bin) => Math.max(max, bin.views), 0);
  return (
    <div className={`flex h-32 items-end ${gapClass}`} aria-hidden="true">
      {bins.map((bin) => {
        const percent = maxViews > 0 ? Math.round((bin.views / maxViews) * 100) : 0;
        return (
          <div
            key={bin.firstKey}
            className="flex-1 rounded-t-sm bg-primary"
            style={{ height: `${percent}%` }}
            title={`${formatViews(bin.views)} views`}
          />
        );
      })}
    </div>
  );
}

/** Label for one disclosure row: a single day or an exact multi-day span. */
function binLabel(bin: ViewsBin): string {
  if (bin.firstKey === bin.lastKey) return formatDayLabel(bin.firstKey);
  return `${formatDayLabel(bin.firstKey)} – ${formatDayLabel(bin.lastKey)}`;
}

function ShareBar({ share, maxShare }: { readonly share: number; readonly maxShare: number }) {
  const percent = Math.round(share * 100);
  // Bars scale relative to the busiest widget so differences stay legible; the
  // percentage text is the accessible source of truth, never the bar alone.
  const width = maxShare > 0 ? Math.round((share / maxShare) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-24 overflow-hidden rounded-full bg-border" aria-hidden="true">
        <div className="h-full rounded-full bg-primary" style={{ width: `${width}%` }} />
      </div>
      <span className="text-caption text-muted tabular-nums">{percent}%</span>
    </div>
  );
}

export function AnalyticsDashboard({ report }: AnalyticsDashboardProps) {
  const phoneBins = binDaily(report.daily, PHONE_MAX_BARS);
  const tabletBins = binDaily(report.daily, TABLET_MAX_BARS);
  const desktopBins = binDaily(report.daily, DESKTOP_MAX_BARS);
  // The disclosure mirrors the finest (desktop) binning, newest first.
  const disclosureBins = [...desktopBins].reverse();
  const maxShare = report.perWidget.reduce((max, row) => Math.max(max, row.share), 0);
  // For the "all" range the range column already IS the all-time total, so a
  // second identical all-time column would be noise rather than information.
  const isAllRange = report.range === 'all';

  const columns: ReadonlyArray<TableColumn<WidgetRangeViews>> = [
    {
      id: 'widget',
      header: 'Widget',
      cell: (row) => (
        <Link
          to={`/widgets/${row.widgetId}`}
          className="font-semibold text-primary hover:underline"
        >
          {row.widgetName}
        </Link>
      ),
    },
    {
      id: 'range',
      header: rangeColumnLabel(report.range),
      numeric: true,
      cell: (row) => <span className="tabular-nums">{formatViews(row.rangeViews)}</span>,
    },
    {
      id: 'share',
      header: 'Share',
      cell: (row) => <ShareBar share={row.share} maxShare={maxShare} />,
    },
    ...(!isAllRange
      ? [
          {
            id: 'allTime',
            header: 'All time',
            numeric: true,
            cell: (row) => (
              <span className="text-muted tabular-nums">{formatViews(row.allTimeViews)}</span>
            ),
          } satisfies TableColumn<WidgetRangeViews>,
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* Summary stat cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          label={`Views · ${rangeLabel(report.range)}`}
          value={formatViews(report.totalViews)}
        />
        <MetricCard label="Average / day" value={formatViews(report.averagePerDay)} />
        {report.peakDay ? (
          <MetricCard
            label="Peak day"
            value={formatViews(report.peakDay.views)}
            hint={formatDayLabel(report.peakDay.key)}
          />
        ) : (
          <MetricCard label="Peak day" value="0" />
        )}
        <MetricCard label="All time" value={formatViews(report.allTimeViews)} />
      </div>

      {/* Bar visualization + accessible disclosure */}
      <section
        className="rounded-card border border-border bg-surface p-4 shadow-card md:p-5"
        aria-label={`Views over the ${rangeLabel(report.range)}`}
      >
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="m-0 text-title font-semibold text-foreground">
            Views over time · {rangeLabel(report.range)}
          </h2>
          <span className="text-micro text-muted">
            <span className="md:hidden">{binningNote(phoneBins)}</span>
            <span className="hidden md:inline lg:hidden">{binningNote(tabletBins)}</span>
            <span className="hidden lg:inline">{binningNote(desktopBins)}</span>
          </span>
        </div>

        {/* Responsive binning: exact whole-day aggregation at every width,
            never a horizontally scrolling chart. */}
        <div className="md:hidden">
          <BarSet bins={phoneBins} gapClass="gap-1" />
        </div>
        <div className="hidden md:block lg:hidden">
          <BarSet bins={tabletBins} gapClass="gap-1" />
        </div>
        <div className="hidden lg:block">
          <BarSet bins={desktopBins} gapClass="gap-0.5" />
        </div>

        <div className="mt-1.5 flex justify-between text-micro text-muted" aria-hidden="true">
          <span>{formatDayLabel(report.firstDayKey)}</span>
          <span>{formatDayLabel(report.lastDayKey)}</span>
        </div>

        <details className="mt-4">
          <summary
            className="
              inline-flex cursor-pointer items-center gap-1.5 rounded-control border border-border
              bg-surface px-3 py-1.5 text-caption font-semibold text-foreground transition-feedback
            "
          >
            View data table
          </summary>
          <div className="mt-3 max-h-72 overflow-y-auto rounded-control border border-border">
            <table className="w-full text-caption">
              <caption className="sr-only">Views by day, {rangeLabel(report.range)}</caption>
              <thead>
                <tr className="border-b border-border bg-canvas text-left">
                  <th
                    scope="col"
                    className="
                      px-4 py-2 text-micro font-semibold tracking-wider text-muted uppercase
                    "
                  >
                    Date
                  </th>
                  <th
                    scope="col"
                    className="
                      px-4 py-2 text-right text-micro font-semibold tracking-wider text-muted
                      uppercase
                    "
                  >
                    Views
                  </th>
                </tr>
              </thead>
              <tbody>
                {disclosureBins.map((bin) => (
                  <tr key={bin.firstKey} className="border-b border-border last:border-0">
                    <td className="py-1.5 pr-6 pl-4 text-muted">{binLabel(bin)}</td>
                    <td className="py-1.5 pr-4 text-right text-foreground tabular-nums">
                      {formatViews(bin.views)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.peakDay ? (
            <p className="mt-2 text-micro text-muted">
              Peak: {formatDayLabel(report.peakDay.key)} — {formatViews(report.peakDay.views)}{' '}
              views. Keyboard and screen-reader equivalent of the visual chart.
            </p>
          ) : (
            <p className="mt-2 text-micro text-muted">
              No views recorded in this range. Zero-view days are listed so time position stays
              accurate.
            </p>
          )}
        </details>
      </section>

      {/* Per-widget comparison */}
      <section aria-label="Views by widget">
        <h2 className="mb-2 text-title font-semibold text-foreground">Views by widget</h2>

        {/* Desktop/tablet: real table */}
        <div
          className="
            hidden overflow-x-auto rounded-card border border-border bg-surface shadow-card
            md:block
          "
        >
          <Table
            columns={columns}
            rows={report.perWidget}
            rowKey={(row) => row.widgetId}
            caption={`Views by widget, ${rangeLabel(report.range)}`}
          />
        </div>

        {/* Phone: stacked rows */}
        <div
          className="
            divide-y divide-border rounded-card border border-border bg-surface px-4 shadow-card
            md:hidden
          "
        >
          {report.perWidget.map((row) => {
            const width = maxShare > 0 ? Math.round((row.share / maxShare) * 100) : 0;
            return (
              <div key={row.widgetId} className="py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <Link
                    to={`/widgets/${row.widgetId}`}
                    className="font-semibold text-primary hover:underline"
                  >
                    {row.widgetName}
                  </Link>
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatViews(row.rangeViews)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <div
                    className="h-2 flex-1 overflow-hidden rounded-full bg-border"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${width}%` }}
                    />
                  </div>
                  <span className="text-micro text-muted tabular-nums">
                    {Math.round(row.share * 100)}% of range
                  </span>
                </div>
                {!isAllRange ? (
                  <div className="mt-1 text-micro text-muted">
                    <span>All time {formatViews(row.allTimeViews)}</span>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <p className="text-caption text-muted">
        Analytics cover widgets you can access, which may include shared widgets, so these figures
        will not reconcile exactly with the Billing page. Informational only — Stripe is the billing
        source of truth.
      </p>
    </div>
  );
}
