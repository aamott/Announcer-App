/**
 * Widget Overview tab (UI-C): a lightweight, generic landing tab for a single
 * widget. It is intentionally low-cost — it reuses the widget already loaded by
 * `WidgetDetailLayout` (via Outlet context) and the same per-widget analytics
 * summary the Analytics tab uses; it does NOT fetch content bodies, full
 * collaborator lists, or design code just to render (see
 * plans/phase-1-ui-widgets.md "Widget detail overview").
 *
 * Content: an at-a-glance stats strip, embed status with copy, and quick links
 * into the deeper sections. No future-phase workflows are introduced here.
 */
import { Link, useParams } from 'react-router-dom';
import { Button } from '@announceit/ui';
import { useAnalytics } from '../../analytics/useAnalytics.js';
import { formatViews } from '../../analytics/metrics.js';
import { useCopyEmbed } from '../../widgets/useCopyEmbed.js';
import { useWidgetDetail } from './widgetDetailContext.js';
import styles from './OverviewTab.module.css';

/** Renders a single view-count stat, tolerant of analytics loading/error. */
function statValue(loading: boolean, error: string | null, value: number | undefined): string {
  if (loading) return '…';
  if (error) return '—';
  return formatViews(value ?? 0);
}

export function OverviewTab() {
  const { widgetId = '' } = useParams();
  // Reuse the widget already loaded by the layout (Outlet context) for the
  // identity recap; the rest of the tab is keyed by the route param so it stays
  // useful even if that load failed (the header surfaces the load state).
  const { widget } = useWidgetDetail();
  const analytics = useAnalytics({ widgetId });
  const { copied, copy } = useCopyEmbed(widgetId);

  const base = `/widgets/${widgetId}`;

  return (
    <div className={styles.wrap}>
      {widget ? (
        <p className={styles.meta}>
          Last updated {new Date(widget.updatedAt).toLocaleDateString()}
        </p>
      ) : null}

      <div className={styles.grid}>
        <section className={styles.card} aria-label="At a glance">
          <h2 className={styles.cardTitle}>At a glance</h2>
          <dl className={styles.stats}>
            <div className={styles.stat}>
              <dt className={styles.statLabel}>Total views</dt>
              <dd className={styles.statValue}>
                {statValue(analytics.loading, analytics.error, analytics.summary?.totalViews)}
              </dd>
            </div>
            <div className={styles.stat}>
              <dt className={styles.statLabel}>This month</dt>
              <dd className={styles.statValue}>
                {statValue(analytics.loading, analytics.error, analytics.summary?.monthlyViews)}
              </dd>
            </div>
          </dl>
          <Link to={`${base}/analytics`} className={styles.cardLink}>
            View analytics
          </Link>
        </section>

        <section className={styles.card} aria-label="Embed status">
          <h2 className={styles.cardTitle}>Embed status</h2>
          <p className={styles.muted}>
            Your widget is ready to embed. Paste its snippet where it should appear on your site.
          </p>
          <div className={styles.cardActions}>
            <Button variant="secondary" onClick={() => void copy()}>
              {copied ? 'Copied!' : 'Copy embed code'}
            </Button>
            <Link to={`${base}/settings`} className={styles.cardLink}>
              View full snippet
            </Link>
          </div>
        </section>

        <section className={styles.card} aria-label="Jump to">
          <h2 className={styles.cardTitle}>Jump to</h2>
          <nav className={styles.links} aria-label="Widget sections">
            <Link to={`${base}/content`} className={styles.cardLink}>
              Manage content
            </Link>
            <Link to={`${base}/design`} className={styles.cardLink}>
              Customize design
            </Link>
            <Link to={`${base}/sharing`} className={styles.cardLink}>
              Sharing &amp; collaborators
            </Link>
            <Link to={`${base}/settings`} className={styles.cardLink}>
              Settings
            </Link>
          </nav>
        </section>
      </div>
    </div>
  );
}
