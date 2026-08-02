/**
 * Shared analytics view (WP-10).
 *
 * This is the SINGLE component rendered by BOTH analytics placements — the
 * top-level `/analytics` page and the widget-detail Analytics tab — so the two
 * feel like one system. Each placement just supplies a computed
 * {@link AnalyticsSummary} and a couple of presentation flags.
 *
 * It renders the Phase 1 metrics only: Total views, Monthly views, and a
 * per-widget breakdown. Per-widget bars use the native, dependency-free
 * `<meter>` element (accessible + no charting library, no inline CSS).
 *
 * The data shown here is INFORMATIONAL. A standing footnote makes clear it is
 * not the billing source of truth (Stripe is), per `plans/phase-1-ui-pages.md`.
 */
import { Link } from 'react-router-dom';
import type { AnalyticsSummary } from './metrics.js';
import { formatViews } from './metrics.js';
import { MetricCard } from './MetricCard.js';
import styles from './AnalyticsDashboard.module.css';

export interface AnalyticsDashboardProps {
  readonly summary: AnalyticsSummary;
  /** Heading for the per-widget breakdown (defaults to "Views by widget"). */
  readonly perWidgetTitle?: string;
  /** When true, widget names link to their own Analytics tab (top-level page). */
  readonly perWidgetLinks?: boolean;
}

export function AnalyticsDashboard({
  summary,
  perWidgetTitle = 'Views by widget',
  perWidgetLinks = false,
}: AnalyticsDashboardProps) {
  // Scale the bars relative to the busiest widget so differences are legible.
  const maxViews = summary.perWidget.reduce((max, w) => Math.max(max, w.views), 0);

  return (
    <div className={styles.dashboard}>
      <div className={styles.metrics}>
        <MetricCard label="Total views" value={formatViews(summary.totalViews)} hint="All time" />
        <MetricCard
          label="Monthly views"
          value={formatViews(summary.monthlyViews)}
          hint="This calendar month"
        />
      </div>

      <section className={styles.breakdown} aria-labelledby="analytics-per-widget-title">
        <h2 id="analytics-per-widget-title" className={styles.breakdownTitle}>
          {perWidgetTitle}
        </h2>
        <ul className={styles.widgetList}>
          {summary.perWidget.map((widget) => (
            <li key={widget.widgetId} className={styles.widgetRow}>
              <span className={styles.widgetName}>
                {perWidgetLinks ? (
                  <Link
                    to={`/widgets/${widget.widgetId}/analytics`}
                    className={styles.widgetLink}
                  >
                    {widget.widgetName}
                  </Link>
                ) : (
                  widget.widgetName
                )}
              </span>
              {/* Native progress bar: accessible and dependency-free. */}
              <meter
                className={styles.bar}
                min={0}
                max={maxViews || 1}
                value={widget.views}
                aria-label={`${widget.widgetName}: ${formatViews(widget.views)} views`}
              />
              <span className={styles.widgetViews}>{formatViews(widget.views)}</span>
            </li>
          ))}
        </ul>
      </section>

      <p className={styles.footnote}>
        Informational analytics only. Billable usage is determined by Stripe-verified
        billing events, not by these dashboard figures.
      </p>
    </div>
  );
}
