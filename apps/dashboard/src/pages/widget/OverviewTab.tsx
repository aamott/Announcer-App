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
import { AlertBanner, CopyButton, cardVariants, cn } from '@announceit/ui';
import { useAnalytics } from '../../analytics/useAnalytics.js';
import { formatViews } from '../../analytics/metrics.js';
import { EmbedVerificationStatus } from '../../widgets/EmbedVerificationStatus.js';
import { buildEmbedSnippet } from '../../widgets/embed.js';
import { useCopyEmbed } from '../../widgets/useCopyEmbed.js';
import { useWidgetDetail } from './widgetDetailContext.js';

/** Vertical card layout shared by the overview sections. */
const sectionCard = cn(cardVariants(), 'flex flex-col gap-3');
/** Primary-colored inline link used for card navigation actions. */
const cardLink = 'font-semibold text-primary hover:underline';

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
  const { copyAction } = useCopyEmbed(widgetId);

  const base = `/widgets/${widgetId}`;

  return (
    <div className="flex flex-col gap-4">
      {widget ? (
        <p className="text-caption text-muted">
          Last updated {new Date(widget.updatedAt).toLocaleDateString()}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className={sectionCard} aria-label="At a glance">
          <h2 className="text-title">At a glance</h2>
          <dl className="flex flex-wrap gap-6">
            <div className="flex flex-col gap-1">
              <dt className="text-caption text-muted">Total views</dt>
              <dd className="text-heading font-bold">
                {statValue(analytics.loading, analytics.error, analytics.summary?.totalViews)}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-caption text-muted">This month</dt>
              <dd className="text-heading font-bold">
                {statValue(analytics.loading, analytics.error, analytics.summary?.monthlyViews)}
              </dd>
            </div>
          </dl>
          <Link to={`${base}/analytics`} className={cardLink}>
            View analytics
          </Link>
        </section>

        <section className={sectionCard} aria-label="Embed status">
          <h2 className="text-title">Embed status</h2>
          {widget ? (
            <EmbedVerificationStatus firstServedAt={widget.firstServedAt} />
          ) : (
            <AlertBanner tone="warning" title="Embed status unavailable">
              Widget details could not be loaded, so runtime verification cannot be confirmed here.
            </AlertBanner>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <CopyButton
              text={buildEmbedSnippet(widgetId)}
              copyAction={copyAction}
              copiedLabel="Copied!"
            >
              Copy embed code
            </CopyButton>
            <Link to={`${base}/settings`} className={cardLink}>
              View full snippet
            </Link>
          </div>
        </section>

        <section className={sectionCard} aria-label="Jump to">
          <h2 className="text-title">Jump to</h2>
          <nav className="flex flex-wrap gap-x-4 gap-y-2" aria-label="Widget sections">
            <Link to={`${base}/content`} className={cardLink}>
              Manage content
            </Link>
            <Link to={`${base}/design`} className={cardLink}>
              Customize design
            </Link>
            <Link to={`${base}/sharing`} className={cardLink}>
              Sharing &amp; collaborators
            </Link>
            <Link to={`${base}/settings`} className={cardLink}>
              Settings
            </Link>
          </nav>
        </section>
      </div>
    </div>
  );
}
