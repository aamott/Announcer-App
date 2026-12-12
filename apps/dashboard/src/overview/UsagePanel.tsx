/**
 * Compact "This month" usage panel for the established-account Overview
 * (visual spec: mockup/overview-established.html — the 320px rail column).
 *
 * Honesty rules (plans/features/billing.md): Stripe is the billing source of
 * truth and usage data is informational only. Billing-period facts (billable
 * views, accrued spend, cap) render only for owners whose billing status
 * loaded; when billing is absent the panel degrades to the calendar-month
 * views rollup with NO cap lines and NO warning — enforcement fails open.
 */
import { Link } from 'react-router-dom';
import type { BillingStatus } from '@announceit/types';
import { UsageMeter } from '@announceit/ui';
import { formatViews } from '../analytics/metrics.js';

function formatMoney(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** Per-widget views breakdown: dash while unavailable, hint when empty, rows otherwise. */
function WidgetViewsBreakdown({ rows }: { rows: readonly UsagePanelRow[] | null }) {
  if (rows === null) return <p className="m-0 mt-2 text-caption text-muted">–</p>;
  if (rows.length === 0) {
    return <p className="m-0 mt-2 text-caption text-muted">No views recorded yet.</p>;
  }
  return (
    <div className="mt-2 flex flex-col gap-2">
      {rows.map((row) => (
        <div key={row.widgetId} className="flex items-center justify-between gap-3 text-caption">
          <span className="truncate text-muted">{row.name}</span>
          <span className="font-semibold text-foreground">
            {formatViews(row.views)}
            {row.restricted ? <span className="text-warning"> ⚠</span> : null}
          </span>
        </div>
      ))}
    </div>
  );
}

/** One per-widget usage row for the breakdown. */
export interface UsagePanelRow {
  readonly widgetId: string;
  readonly name: string;
  readonly views: number;
  /** True when this widget is currently hidden by cap enforcement. */
  readonly restricted: boolean;
}

export interface UsagePanelProps {
  /** Owner billing facts when loaded; null fails open (no cap lines). */
  readonly billing: BillingStatus | null;
  /** Per-widget calendar-month views, highest first; null while unavailable. */
  readonly rows: readonly UsagePanelRow[] | null;
}

export function UsagePanel({ billing, rows }: UsagePanelProps) {
  const monthlyTotal = rows?.reduce((sum, row) => sum + row.views, 0) ?? null;
  // Billing-period views are the honest billable number when available; the
  // calendar-month rollup is the informational fallback.
  const headlineViews = billing?.viewsThisPeriod ?? monthlyTotal;
  const capCents = billing?.spendingCapCents ?? null;

  return (
    <aside
      className="h-fit rounded-card border border-border bg-surface p-4 shadow-card"
      aria-labelledby="usage-title"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="usage-title" className="m-0 text-title font-semibold text-foreground">
            This month
          </h2>
          <p className="m-0 mt-0.5 text-caption text-muted">
            Usage is informational; Stripe remains billing truth.
          </p>
        </div>
        <Link
          to="/analytics"
          className="shrink-0 text-caption font-semibold whitespace-nowrap text-primary"
        >
          Analytics →
        </Link>
      </div>

      <div className="mt-4">
        <div className="flex items-baseline gap-2">
          <span className="text-heading font-semibold text-foreground">
            {headlineViews === null ? '–' : formatViews(headlineViews)}
          </span>
          <span className="text-caption text-muted">
            {billing ? 'billable views' : 'views this month'}
          </span>
        </div>
        {billing && capCents !== null && capCents > 0 ? (
          <UsageMeter
            className="mt-3"
            value={billing.accruedCents}
            max={capCents}
            label={`of ${formatMoney(capCents)} cap`}
            description={`${formatMoney(billing.accruedCents)} accrued this period`}
          />
        ) : null}
      </div>

      <div className="mt-5 border-t border-border pt-4">
        <h3 className="m-0 text-micro font-semibold tracking-wider text-muted uppercase">
          Views by widget
        </h3>
        <WidgetViewsBreakdown rows={rows} />
      </div>
    </aside>
  );
}
