/**
 * First-run activation checklist for the signed-in Overview — the compact
 * action-first header that IS the page until activation completes
 * (`plan:overview-content-refresh`; visual spec: mockup/overview-first-run.html
 * and mockup/onboarding-create-inline.html).
 *
 * Four steps: create widget → publish → install → verify. Publishing and
 * installing are independent parallel tracks. Install/verify never duplicate
 * snippet-copy or verification UI here — they deep-link into guided setup
 * (`/widgets/:id/setup`), which owns platform-tailored paste steps, copying,
 * and passive serve verification. Copy clicks remain honest browser-local
 * progress; completion evidence comes from `firstServedAt` alone.
 *
 * In the true zero state, step 1 is an inline creation form — one real input
 * (name), type stated as a caption — so creation never hides behind a modal.
 */
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FEED_CONTENT,
  isFeedWidgetType,
  WIDGET_TYPES,
  type Announcement,
  type Widget,
  type WidgetType,
} from '@announceit/types';
import {
  AlertBanner,
  Badge,
  Button,
  Input,
  Spinner,
  StatusMessage,
  cn,
  type ChecklistItemStatus,
} from '@announceit/ui';
import { deriveOnboardingProgress, type OnboardingStepId } from './onboardingProgress.js';
import { useEmbedProgress } from './useEmbedProgress.js';

export interface OnboardingChecklistProps {
  readonly widgets: readonly Widget[];
  readonly announcements: readonly Announcement[];
  readonly loading?: boolean;
  readonly error?: string | null;
  readonly canPublishAnywhere: boolean;
  /**
   * Persists a widget created through the inline zero-state form and resolves
   * with the created row. Injected so the checklist stays testable; the
   * Overview page wires the real mutation and cap rules.
   */
  readonly onCreateWidget: (name: string) => Promise<Widget>;
}

const STEP_TITLES: Record<OnboardingStepId, string> = {
  'create-widget': 'Create a widget',
  'publish-announcement': 'Publish your first announcement',
  'install-embed': 'Put it on your website',
  'verify-embed': 'Confirm it’s live',
};

function publishStepTitle(type: WidgetType | undefined): string {
  if (type === 'callout') return `Add your first ${WIDGET_TYPES[type].label}`;
  if (type && type !== 'announcement') {
    return `Publish your first ${FEED_CONTENT[type].item}`;
  }
  return STEP_TITLES['publish-announcement'];
}

/** Collapsed-preview captions for steps the user cannot act on yet. */
const STEP_PREVIEW_CAPTIONS: Record<OnboardingStepId, string> = {
  'create-widget': 'One input — type is Announcement.',
  'publish-announcement': 'The first message your visitors will see.',
  'install-embed': 'Copy one snippet, paste it in your site builder.',
  'verify-embed': 'We detect the first real page visit automatically.',
};

const actionLinkClasses = cn(
  'inline-flex shrink-0 items-center justify-center rounded-control px-3 py-1.5 text-caption',
  'font-semibold transition-feedback',
  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary',
);

export function OnboardingChecklist({
  widgets,
  announcements,
  loading = false,
  error = null,
  canPublishAnywhere,
  onCreateWidget,
}: OnboardingChecklistProps) {
  const { copiedWidgetIds } = useEmbedProgress();
  const progress = deriveOnboardingProgress({ widgets, announcements, copiedWidgetIds });

  if (loading) {
    return (
      <div className="mx-auto flex w-full max-w-narrow justify-center py-8">
        <Spinner label="Loading onboarding checklist" />
      </div>
    );
  }

  // Once content is published and a widget has been served, first-run onboarding
  // has done its job. Verification remains available on each widget's page.
  if (progress.complete) return null;

  const hasWidgets = widgets.length > 0;
  const targetWidget = widgets.find((widget) => widget.id === progress.targetWidgetId) ?? null;
  const targetWidgetName = targetWidget?.name ?? widgets[0]?.name ?? null;
  const widgetIds = new Set(widgets.map((widget) => widget.id));
  const firstPublished = announcements.find(
    (announcement) => announcement.published && widgetIds.has(announcement.widgetId),
  );
  const savedCalloutHeading = widgets
    .find((widget) => widget.type === 'callout' && widget.config.callout?.heading.trim())
    ?.config.callout?.heading.trim();
  const publishDetail = firstPublished?.title ?? savedCalloutHeading ?? null;
  const completedCount = progress.steps.filter((step) => step.status === 'complete').length;
  const totalSteps = progress.steps.length;
  const percent = Math.round((completedCount / totalSteps) * 100);
  const publishCurrent = progress.steps.some(
    (step) => step.id === 'publish-announcement' && step.status === 'current',
  );

  return (
    <div className="mx-auto w-full max-w-narrow">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1 className="text-title font-semibold text-foreground">
            {targetWidgetName ? `Let’s get ${targetWidgetName} live` : 'Get your widget live'}
          </h1>
          <p className="mt-0.5 text-caption text-muted">
            {hasWidgets
              ? 'Publish content and install the embed in either order — verification completes activation.'
              : 'Four steps, about 5 minutes. You’ll need access to your site’s editor or builder.'}
          </p>
        </div>
        <div className="flex items-center gap-2.5 text-caption">
          <span className="font-semibold text-foreground">
            {completedCount} of {totalSteps}
          </span>
          <progress
            className="h-2 w-20 progress-primary sm:w-28"
            value={percent}
            max={100}
            aria-label="Setup progress"
          >
            {percent}%
          </progress>
          <span className="hidden text-micro text-muted sm:inline">usually 5–8 min</span>
        </div>
      </div>

      {error ? (
        <div className="mt-4">
          <AlertBanner tone="warning" title="Some onboarding data could not be loaded">
            {error} The checklist below uses the latest data available.
          </AlertBanner>
        </div>
      ) : null}

      <section className="mt-4" aria-label="Your setup journey">
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {progress.steps.map((step, index) => {
            let body: ReactNode;
            if (step.status === 'complete') {
              body = (
                <CompletedStepBody
                  stepId={step.id}
                  widgets={widgets}
                  firstPublishedTitle={publishDetail}
                  title={
                    step.id === 'publish-announcement'
                      ? publishStepTitle(targetWidget?.type)
                      : STEP_TITLES[step.id]
                  }
                />
              );
            } else if (step.status === 'incomplete') {
              body = (
                <div className="flex min-h-8 items-center">
                  <div className="min-w-0">
                    <h3 className="text-body font-semibold text-foreground">
                      {step.id === 'publish-announcement'
                        ? publishStepTitle(targetWidget?.type)
                        : STEP_TITLES[step.id]}
                    </h3>
                    <p className="mt-0.5 text-caption text-muted">
                      {step.id === 'verify-embed'
                        ? 'Guided setup verifies the first browser serve automatically when a visitor loads your site.'
                        : STEP_PREVIEW_CAPTIONS[step.id]}
                    </p>
                  </div>
                </div>
              );
            } else {
              body = (
                <CurrentStepBody
                  stepId={step.id}
                  targetWidget={targetWidget}
                  canPublishAnywhere={canPublishAnywhere}
                  onCreateWidget={onCreateWidget}
                  parallel={step.id === 'install-embed' && publishCurrent}
                />
              );
            }
            return (
              <StepCard key={step.id} stepNumber={index + 1} status={step.status}>
                {body}
              </StepCard>
            );
          })}
        </ol>
      </section>
    </div>
  );
}

interface StepCardProps {
  readonly stepNumber: number;
  readonly status: ChecklistItemStatus;
  readonly children: ReactNode;
}

/** Screen-reader label for a step's status. */
function stepStatusLabel(status: ChecklistItemStatus): string {
  if (status === 'complete') return 'Done';
  if (status === 'current') return 'Current';
  return 'Incomplete';
}

/** One numbered step row: complete = success check, current = primary, incomplete = muted. */
function StepCard({ stepNumber, status, children }: StepCardProps) {
  return (
    <li
      aria-current={status === 'current' ? 'step' : undefined}
      className={cn(
        'rounded-card border bg-surface p-4 shadow-card',
        status === 'current' ? 'border-primary' : 'border-border',
        status === 'incomplete' && 'opacity-75',
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-full text-body font-bold',
            status === 'complete' && 'bg-success text-success-contrast',
            status === 'current' && 'bg-primary text-primary-contrast',
            status === 'incomplete' && 'border border-border bg-canvas text-muted',
          )}
        >
          {status === 'complete' ? '✓' : stepNumber}
        </span>
        <div className="min-w-0 flex-1">
          <span className="sr-only">{`${stepStatusLabel(status)}: `}</span>
          {children}
        </div>
        {status === 'complete' ? (
          <span className="text-micro font-semibold text-success">Done</span>
        ) : null}
      </div>
    </li>
  );
}

/** Collapsed one-line summary for a finished step. */
function CompletedStepBody({
  stepId,
  widgets,
  firstPublishedTitle,
  title,
}: {
  readonly stepId: OnboardingStepId;
  readonly widgets: readonly Widget[];
  readonly firstPublishedTitle: string | null;
  readonly title: string;
}) {
  let detail: string | null = null;
  if (stepId === 'create-widget') {
    detail = widgets[0]?.name ?? null;
  } else if (stepId === 'publish-announcement' && firstPublishedTitle) {
    detail = `“${firstPublishedTitle}”`;
  }
  return (
    <div className="flex min-h-8 items-center">
      <div className="min-w-0">
        <h3 className="text-body font-semibold text-foreground">{title}</h3>
        {detail ? <p className="mt-0.5 truncate text-caption text-muted">{detail}</p> : null}
      </div>
    </div>
  );
}

interface CurrentStepBodyProps {
  readonly stepId: OnboardingStepId;
  readonly targetWidget: Widget | null;
  readonly canPublishAnywhere: boolean;
  readonly onCreateWidget: (name: string) => Promise<Widget>;
  /** True while the publish step is also current — install is a parallel track. */
  readonly parallel: boolean;
}

function CurrentStepBody({
  stepId,
  targetWidget,
  canPublishAnywhere,
  onCreateWidget,
  parallel,
}: CurrentStepBodyProps) {
  const feedContent =
    targetWidget && isFeedWidgetType(targetWidget.type) ? FEED_CONTENT[targetWidget.type] : null;
  const calloutTarget = targetWidget?.type === 'callout';
  let publishLink = '/content?create=1';
  let publishAction = 'Write announcement';
  let publishDescription =
    'Write the message visitors should see first. You can do this before or after installing the embed.';
  if (calloutTarget && targetWidget) {
    publishLink = `/widgets/${targetWidget.id}`;
    publishAction = `Edit ${WIDGET_TYPES.callout.label} content`;
    publishDescription = `Add the message visitors should see. The embed will show your saved ${WIDGET_TYPES.callout.label} content.`;
  } else if (feedContent && targetWidget?.type !== 'announcement') {
    publishLink = `/content?create=1&widget=${targetWidget?.id}`;
    publishAction = `Write ${feedContent.item}`;
    publishDescription = `Add the first ${feedContent.item} visitors should see. You can do this before or after installing the embed.`;
  }
  const showPublishLink = calloutTarget || canPublishAnywhere;

  switch (stepId) {
    case 'create-widget':
      return <InlineCreateForm onCreateWidget={onCreateWidget} />;
    case 'publish-announcement':
      return (
        <div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-body font-semibold text-foreground">
                  {publishStepTitle(targetWidget?.type)}
                </h3>
                <Badge tone="info">Current</Badge>
              </div>
              <p className="mt-0.5 text-caption text-muted">{publishDescription}</p>
            </div>
            {showPublishLink ? (
              <Link
                to={publishLink}
                className={cn(actionLinkClasses, 'border border-border bg-canvas text-foreground')}
              >
                {publishAction}
              </Link>
            ) : null}
          </div>
          {!showPublishLink ? (
            <p className="mt-2 text-caption text-muted">
              You need a widget you can publish to before creating content.
            </p>
          ) : null}
        </div>
      );
    case 'install-embed':
      return targetWidget ? (
        <InstallCurrentBody targetWidget={targetWidget} parallel={parallel} />
      ) : null;
    case 'verify-embed':
      // Passive step: no user action ever lives here — guided setup watches
      // for the first serve. Shown as current only while verification is the
      // sole remaining fact.
      return (
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-body font-semibold text-foreground">
              {STEP_TITLES['verify-embed']}
            </h3>
            <Badge tone="info">Current</Badge>
          </div>
          <p className="mt-0.5 text-caption text-muted">
            Guided setup verifies the first browser serve automatically when a visitor loads your
            site.
          </p>
        </div>
      );
  }
}

/** Zero-state inline creation: one real input, type stated as a caption. */
function InlineCreateForm({
  onCreateWidget,
}: {
  readonly onCreateWidget: (name: string) => Promise<Widget>;
}) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    try {
      const widget = await onCreateWidget(trimmed);
      // Activation funnel: the install track is the long pole (it needs the
      // customer's own website), so creation hands straight into guided setup.
      // The publish track stays open in parallel whenever they return here.
      await navigate(`/widgets/${widget.id}/setup`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create widget.');
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-body font-semibold text-foreground">Create your widget</h3>
        <Badge tone="info">Current</Badge>
      </div>
      <form className="mt-3" onSubmit={(event) => void handleCreate(event)}>
        <label htmlFor="onboarding-widget-name" className="block text-caption font-semibold">
          What should we call it?
        </label>
        <Input
          id="onboarding-widget-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Product updates"
          autoComplete="off"
          enterKeyHint="go"
          className="mt-1.5"
        />
        <p className="mt-1.5 text-micro text-muted">
          This name is just for you — visitors never see it.
        </p>
        <p className="mt-3 text-caption text-muted">
          Type: <span className="font-semibold text-foreground">Announcement</span> · You can design
          it after it’s created.
        </p>
        {error ? (
          <div className="mt-2">
            <StatusMessage tone="error">{error}</StatusMessage>
          </div>
        ) : null}
        <Button
          type="submit"
          disabled={busy || name.trim().length === 0}
          className="mt-3 w-full sm:w-auto"
        >
          {busy ? 'Creating…' : 'Create widget'}
        </Button>
      </form>
    </div>
  );
}

/**
 * The current install step: a deep link into guided setup only. Copying,
 * platform-tailored paste steps, snippet display, and verification all live
 * inside `/widgets/:id/setup` — nothing here duplicates those affordances.
 */
function InstallCurrentBody({
  targetWidget,
  parallel,
}: {
  readonly targetWidget: Widget;
  readonly parallel: boolean;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-body font-semibold text-foreground">{STEP_TITLES['install-embed']}</h3>
        <Badge tone="info">Current</Badge>
        {parallel ? <Badge>Parallel with step 2</Badge> : null}
      </div>
      <p className="mt-1 text-caption text-muted">
        Guided setup asks where your site is built, shows the exact paste step for that platform,
        and watches for the first real page visit.
      </p>

      <div className="mt-3 rounded-card border border-border bg-canvas p-3">
        <p className="m-0 text-caption font-semibold text-foreground">Ready to install it?</p>
        <p className="m-0 mt-0.5 text-caption text-muted">
          The setup mode resumes at the furthest unfinished step if you leave and come back.
        </p>
        <div className="mt-2">
          <Link
            to={`/widgets/${targetWidget.id}/setup`}
            className={cn(actionLinkClasses, 'bg-primary text-primary-contrast')}
          >
            Open guided setup
          </Link>
        </div>
      </div>
    </div>
  );
}
