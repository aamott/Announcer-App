/**
 * Pure derivation for the first-run onboarding checklist.
 *
 * Four steps in display order: create widget → publish → install → verify.
 * Server-backed facts (widgets, published announcements, saved Callout copy, browser-embed serve
 * verification) always win over browser-local progress. Copy clicks are honest
 * local progress only: they advance the install step so the checklist reflects
 * movement, but they are never treated as evidence of a working embed — only
 * `firstServedAt` is (and even that is serve-path evidence, not proof of
 * installation or rendering on a particular page).
 *
 * Ordering is deliberately relaxed where facts allow: publishing content and
 * installing the embed are independent, so both can be current in parallel
 * once a widget exists. Only widget creation is a hard serial gate.
 */
import { safeCalloutUrl, type Announcement, type Widget } from '@announceit/types';
import type { ChecklistItemStatus } from '@announceit/ui';

export type OnboardingStepId =
  'create-widget' | 'publish-announcement' | 'install-embed' | 'verify-embed';

interface OnboardingStepState {
  readonly id: OnboardingStepId;
  readonly status: ChecklistItemStatus;
}

export interface OnboardingProgressInput {
  readonly widgets: readonly (Pick<Widget, 'id' | 'firstServedAt'> &
    Partial<Pick<Widget, 'type' | 'config'>>)[];
  readonly announcements: readonly Pick<Announcement, 'widgetId' | 'published'>[];
  /**
   * Browser-local copy signals (see `useEmbedProgress`). Copying inside guided
   * setup counts: it is the same honest local-progress evidence the checklist
   * has always used, never proof of installation.
   */
  readonly copiedWidgetIds: readonly string[];
}

export interface OnboardingProgressState {
  /** Widget used for install guidance. Newest unverified widget first. */
  readonly targetWidgetId: string | null;
  /** First widget factually served by the runtime, when one exists. */
  readonly verifiedWidgetId: string | null;
  readonly steps: readonly OnboardingStepState[];
  readonly complete: boolean;
}

const STEP_ORDER: readonly OnboardingStepId[] = [
  'create-widget',
  'publish-announcement',
  'install-embed',
  'verify-embed',
];

/**
 * Derives ordered checklist state from real product data plus honest local progress.
 *
 * @param input - Widgets, announcements, and browser-local copy marks.
 * @returns Step states in display order. Publish and install are independent
 *   parallel tracks: both are current at once once a widget exists. Verify is
 *   passive — it only becomes current once the install step has local or
 *   verified progress, and completes solely on a verified serve.
 */
/**
 * Step status: complete when its evidence exists; otherwise current once the
 * step is actionable, else not yet started.
 */
function stepStatus(complete: boolean, actionable: boolean): ChecklistItemStatus {
  if (complete) return 'complete';
  return actionable ? 'current' : 'incomplete';
}

export function deriveOnboardingProgress(input: OnboardingProgressInput): OnboardingProgressState {
  const target = input.widgets.find((widget) => widget.firstServedAt === null) ?? input.widgets[0];
  const verified = input.widgets.find((widget) => widget.firstServedAt !== null) ?? null;
  const widgetIds = new Set(input.widgets.map((widget) => widget.id));
  const hasWidget = input.widgets.length > 0;
  const hasPublishedAnnouncement = input.announcements.some(
    (announcement) => announcement.published && widgetIds.has(announcement.widgetId),
  );
  const hasSavedCalloutCopy = input.widgets.some(({ type, config }) => {
    const callout = config?.callout;
    return (
      type === 'callout' &&
      callout &&
      Boolean(
        callout.heading.trim() ||
        callout.body.trim() ||
        (callout.linkLabel.trim() && safeCalloutUrl(callout.linkUrl)),
      )
    );
  });
  const isVerified = verified !== null;
  const copied = target ? input.copiedWidgetIds.includes(target.id) : false;

  const completion: Record<OnboardingStepId, boolean> = {
    'create-widget': hasWidget,
    'publish-announcement': hasPublishedAnnouncement || hasSavedCalloutCopy,
    // Verification is stronger checklist evidence than local copy state. It
    // means the runtime served an active payload to a browser-originated embed
    // request, not that a particular desired page is certainly installed.
    'install-embed': isVerified || copied,
    'verify-embed': isVerified,
  };

  const statuses: Record<OnboardingStepId, ChecklistItemStatus> = {
    // Creation is the one serial gate: nothing else is actionable before it.
    'create-widget': completion['create-widget'] ? 'complete' : 'current',
    'publish-announcement': stepStatus(completion['publish-announcement'], hasWidget),
    'install-embed': stepStatus(completion['install-embed'], hasWidget),
    // Passive step: no user action lives here, so it is never "current" until
    // the install step shows progress and only verification remains.
    'verify-embed': stepStatus(completion['verify-embed'], completion['install-embed']),
  };

  const steps = STEP_ORDER.map((id) => ({ id, status: statuses[id] }));

  return {
    targetWidgetId: target?.id ?? null,
    verifiedWidgetId: verified?.id ?? null,
    steps,
    complete: steps.every((step) => step.status === 'complete'),
  };
}
