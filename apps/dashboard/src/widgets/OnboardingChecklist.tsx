/**
 * First-run onboarding checklist for the signed-in Overview.
 *
 * The sequence is factual where durable data exists: widget creation, published
 * content, and browser-embed serve verification come from product data.
 * Copy/install clicks have no backend schema, so they are explicit local
 * progress signals and are never treated as evidence of a working embed.
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Announcement, Widget } from '@announceit/types';
import {
  AlertBanner,
  Button,
  Checklist,
  ChecklistItem,
  Spinner,
  cardVariants,
  cn,
} from '@announceit/ui';
import { EmbedCode } from './EmbedCode.js';
import { EmbedInstallGuide } from './EmbedInstallGuide.js';
import { EmbedVerificationStatus } from './EmbedVerificationStatus.js';
import { deriveOnboardingProgress, type OnboardingStepId } from './onboardingProgress.js';
import { useEmbedProgress } from './useEmbedProgress.js';

export interface OnboardingChecklistProps {
  readonly widgets: readonly Widget[];
  readonly announcements: readonly Announcement[];
  readonly loading?: boolean;
  readonly error?: string | null;
  readonly canPublishAnywhere: boolean;
  readonly onRefresh?: () => void;
}

const STEP_TITLES: Record<OnboardingStepId, string> = {
  'create-widget': 'Create a widget',
  'publish-announcement': 'Publish your first announcement',
  'copy-embed': 'Copy the embed code',
  'install-embed': 'Install it on your website',
  'verify-embed': 'Confirm the first browser serve',
};

/** Compact card action wrapper shared by the actionable current steps. */
function StepActions({ children }: { readonly children: ReactNode }) {
  return <div className="mt-2 flex flex-wrap items-center gap-2">{children}</div>;
}

export function OnboardingChecklist({
  widgets,
  announcements,
  loading = false,
  error = null,
  canPublishAnywhere,
  onRefresh,
}: OnboardingChecklistProps) {
  const { copiedWidgetIds, installedWidgetIds, markCopied, markInstalled } = useEmbedProgress();
  const progress = deriveOnboardingProgress({
    widgets,
    announcements,
    copiedWidgetIds,
    installedWidgetIds,
  });

  if (loading) {
    return (
      <section className={cn(cardVariants(), 'flex flex-col gap-3')} aria-label="Onboarding">
        <Spinner label="Loading onboarding checklist" />
      </section>
    );
  }

  // Once content is published and a widget has been served, first-run onboarding
  // has done its job. Verification remains available on each widget's Overview tab.
  if (progress.complete) return null;

  const targetWidgetId = progress.targetWidgetId;
  const targetWidget = widgets.find((widget) => widget.id === targetWidgetId) ?? null;

  function actionsFor(stepId: OnboardingStepId): ReactNode {
    switch (stepId) {
      case 'create-widget':
        return (
          <StepActions>
            <Link to="/widgets">
              <Button>Create a widget</Button>
            </Link>
          </StepActions>
        );
      case 'publish-announcement':
        return canPublishAnywhere ? (
          <StepActions>
            <Link to="/content?create=1">
              <Button>Publish an announcement</Button>
            </Link>
          </StepActions>
        ) : (
          <p className="mt-2 text-caption text-muted">
            You need a widget you can publish to before creating content.
          </p>
        );
      case 'copy-embed':
        return targetWidgetId ? (
          <div className="mt-2 flex flex-col gap-2">
            <EmbedCode widgetId={targetWidgetId} onCopied={() => markCopied(targetWidgetId)} />
            <p className="text-caption text-muted">
              Copy progress is remembered on this device only; verification below uses real runtime
              data.
            </p>
          </div>
        ) : null;
      case 'install-embed':
        return targetWidgetId ? (
          <div className="mt-2 flex flex-col gap-3">
            <EmbedInstallGuide />
            <StepActions>
              <Button variant="secondary" onClick={() => markInstalled(targetWidgetId)}>
                Mark as installed
              </Button>
            </StepActions>
            <p className="text-caption text-muted">
              This is a self-reported progress step. The final verification happens automatically.
            </p>
          </div>
        ) : null;
      case 'verify-embed':
        return (
          <div className="mt-2 flex flex-col gap-2">
            {targetWidget ? (
              <EmbedVerificationStatus firstServedAt={targetWidget.firstServedAt} />
            ) : null}
            <p className="text-caption text-muted">
              Visit the published page where you installed the widget, then check again.
            </p>
            {onRefresh ? (
              <div>
                <Button variant="secondary" onClick={onRefresh}>
                  Check again
                </Button>
              </div>
            ) : null}
          </div>
        );
      default:
        return null;
    }
  }

  return (
    <section
      className={cn(cardVariants(), 'flex flex-col gap-4')}
      aria-labelledby="onboarding-checklist-heading"
    >
      <div className="flex flex-col gap-1">
        <h2 id="onboarding-checklist-heading" className="text-title">
          Get your first widget live
        </h2>
        <p className="text-caption text-muted">
          Follow these steps to publish content, install the embed, and confirm the runtime serves
          it to a browser-originated embed request.
        </p>
      </div>

      {error ? (
        <AlertBanner tone="warning" title="Some onboarding data could not be loaded">
          {error} The checklist below uses the latest data available.
        </AlertBanner>
      ) : null}

      <Checklist aria-label="First widget setup progress">
        {progress.steps.map((step) => (
          <ChecklistItem key={step.id} status={step.status} title={STEP_TITLES[step.id]}>
            {step.status === 'current' ? actionsFor(step.id) : null}
          </ChecklistItem>
        ))}
      </Checklist>
    </section>
  );
}
