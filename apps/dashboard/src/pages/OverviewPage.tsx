/**
 * Overview (`/`): the signed-in home base, repositioned as attention triage
 * (`plan:overview-content-refresh`; visual spec: mockup/overview-*.html).
 *
 * Two mutually exclusive faces:
 *
 * - **First-run** — while the activation checklist is incomplete it IS the
 *   page: no title chrome, no stat tiles, no empty activity feeds. Install and
 *   verification deep-link into guided setup rather than duplicating its UI.
 * - **Established** — a needs-attention triage list first (cap/restricted
 *   widgets, never-served widgets, aging drafts), then recently edited content
 *   and one compact usage panel. When nothing needs attention a positive
 *   one-line all-clear renders instead of a void; there are no vanity stat
 *   cards. Pending-invitation items slot in once `plan:collaboration-inbox`
 *   exists — they are deliberately absent until then.
 *
 * Everything derives from already-loaded account data (one widgets query, one
 * announcements query, the batched role map, one bounded usage rollup, and
 * owner-only billing status) — never per-widget fanout. Billing enforcement
 * fails open: no billing data, no cap alarm.
 */
import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Announcement, Widget } from '@announceit/types';
import { Button, Spinner, StatusMessage } from '@announceit/ui';
import { Page } from '../components/Page.js';
import { useSession } from '../auth/SessionContext.js';
import { useWidgets } from '../widgets/useWidgets.js';
import { useWidgetViews } from '../widgets/useWidgetViews.js';
import { createWidget } from '../widgets/widgetsApi.js';
import { useAnnouncements } from '../content/useAnnouncements.js';
import { usePublishableWidgets } from '../content/usePublishableWidgets.js';
import { OnboardingChecklist } from '../widgets/OnboardingChecklist.js';
import { deriveOnboardingProgress } from '../widgets/onboardingProgress.js';
import { useEmbedProgress } from '../widgets/useEmbedProgress.js';
import { useBillingStatus } from '../api/billing.js';
import { deriveAttentionItems } from '../overview/attention.js';
import { AttentionList } from '../overview/AttentionList.js';
import { RecentlyEditedPanel } from '../overview/RecentlyEditedPanel.js';
import { UsagePanel, type UsagePanelRow } from '../overview/UsagePanel.js';

const RECENTLY_EDITED_LIMIT = 5;

export function OverviewPage() {
  const { user } = useSession();
  const {
    widgets,
    loading: widgetsLoading,
    error: widgetsError,
    reload: reloadWidgets,
  } = useWidgets();
  const {
    announcements,
    loading: announcementsLoading,
    error: announcementsError,
  } = useAnnouncements();
  const { canPublishAnywhere } = usePublishableWidgets(widgets);
  const { copiedWidgetIds } = useEmbedProgress();

  const loading = widgetsLoading || announcementsLoading;
  const error = widgetsError ?? announcementsError;

  const progress = deriveOnboardingProgress({ widgets, announcements, copiedWidgetIds });
  const firstRun = !progress.complete;

  if (loading && widgets.length === 0) {
    return (
      <div className="flex justify-center py-16">
        <Spinner label="Loading overview" />
      </div>
    );
  }

  if (firstRun) {
    return (
      <div className="pt-2 md:pt-4">
        <OnboardingChecklist
          widgets={widgets}
          announcements={announcements}
          loading={loading}
          error={error}
          canPublishAnywhere={canPublishAnywhere}
          onCreateWidget={(name) => {
            // The page renders only behind RequireAuth; a missing user rejects
            // loudly rather than silently dropping the creation.
            if (!user) {
              return Promise.reject(new Error('You must be signed in to create a widget.'));
            }
            return createWidget({ ownerId: user.id, name, type: 'announcement' });
          }}
        />
      </div>
    );
  }

  return (
    <EstablishedOverview
      widgets={widgets}
      announcements={announcements}
      error={error}
      canPublishAnywhere={canPublishAnywhere}
      onRetry={reloadWidgets}
    />
  );
}

interface EstablishedOverviewProps {
  readonly widgets: readonly Widget[];
  readonly announcements: readonly Announcement[];
  readonly error: string | null;
  readonly canPublishAnywhere: boolean;
  readonly onRetry: () => void;
}

function EstablishedOverview({
  widgets,
  announcements,
  error,
  canPublishAnywhere,
  onRetry,
}: EstablishedOverviewProps) {
  const navigate = useNavigate();
  const { user } = useSession();
  const ownsAnyWidget = Boolean(user) && widgets.some((widget) => widget.ownerId === user?.id);
  // Owner-only billing, fail-open: loading/error states yield null and simply
  // suppress cap lines — never a false alarm.
  const billing = useBillingStatus(ownsAnyWidget);
  const billingStatus = ownsAnyWidget ? billing.status : null;

  // Second-pass monthly rollup; skipped entirely when there is nothing to show.
  const { viewsByWidgetId } = useWidgetViews(widgets.length > 0);

  // Single reference instant per render so group derivations never straddle
  // a boundary within one paint.
  const now = Date.now();

  const attentionItems = deriveAttentionItems({
    widgets,
    announcements,
    billing: billingStatus
      ? {
          billableUsageBlocked: billingStatus.servingRestriction.billableUsageBlocked,
          allowanceRestricted: billingStatus.servingRestriction.allowanceRestricted,
          spendingCapBlocked: billingStatus.servingRestriction.spendingCapBlocked,
        }
      : null,
    now,
  });

  const recentlyEdited = useMemo(
    () =>
      [...announcements]
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
        .slice(0, RECENTLY_EDITED_LIMIT),
    [announcements],
  );

  const widgetNameOf = useMemo(() => {
    const names = new Map(widgets.map((widget) => [widget.id, widget.name]));
    return (widgetId: string) => names.get(widgetId);
  }, [widgets]);

  const usageRows: readonly UsagePanelRow[] | null = useMemo(() => {
    if (!viewsByWidgetId) return null;
    const restricted = Boolean(billingStatus?.servingRestriction.billableUsageBlocked);
    return widgets
      .map((widget) => ({
        widgetId: widget.id,
        name: widget.name,
        views: viewsByWidgetId.get(widget.id) ?? 0,
        restricted: restricted && widget.status === 'active',
      }))
      .sort((a, b) => b.views - a.views || a.name.localeCompare(b.name));
  }, [widgets, viewsByWidgetId, billingStatus]);

  const monthlyViews =
    billingStatus?.viewsThisPeriod ??
    (viewsByWidgetId ? [...viewsByWidgetId.values()].reduce((sum, views) => sum + views, 0) : null);

  return (
    <Page
      title="Overview"
      subtitle="What needs your attention, plus the fastest route back to recent work."
      actions={
        canPublishAnywhere ? (
          <Button onClick={() => navigate('/content?create=1')}>+ Create</Button>
        ) : null
      }
    >
      {error ? (
        <StatusMessage tone="error">
          {error}{' '}
          <button type="button" className="font-semibold underline" onClick={onRetry}>
            Try again
          </button>
        </StatusMessage>
      ) : null}

      {attentionItems.length > 0 ? (
        <AttentionList items={attentionItems} />
      ) : (
        <section aria-label="Account health">
          <div
            className="
              flex flex-col gap-3 rounded-card border border-success bg-surface px-4 py-3
              text-caption text-foreground
              sm:flex-row sm:items-center
            "
            role="status"
          >
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <span
                className="mt-1.5 size-2.5 shrink-0 rounded-full bg-success"
                aria-hidden="true"
              />
              <p className="m-0 min-w-0">
                <strong className="font-semibold">Everything is live and serving.</strong>{' '}
                <span className="text-muted">
                  {monthlyViews === null
                    ? 'No setup blockers or stale drafts.'
                    : `${monthlyViews.toLocaleString('en-US')} views this month · no setup blockers or stale drafts.`}
                </span>
              </p>
            </div>
            <Link to="/analytics" className="shrink-0 font-semibold text-primary">
              View analytics →
            </Link>
          </div>
        </section>
      )}

      <section
        className="grid gap-5 lg:grid-cols-overview-body"
        aria-label="Recent content and monthly usage"
      >
        <RecentlyEditedPanel announcements={recentlyEdited} widgetNameOf={widgetNameOf} now={now} />
        <UsagePanel billing={billingStatus} rows={usageRows} />
      </section>
    </Page>
  );
}
