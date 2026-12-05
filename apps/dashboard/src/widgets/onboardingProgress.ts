/**
 * Pure derivation for the first-run onboarding checklist.
 *
 * Server-backed facts (widgets, published announcements, browser-embed serve
 * verification) always win over browser-local progress. For checklist
 * progression, a verified browser-embed serve is stronger evidence than local
 * copy/install click state, while still not proving installation on a
 * particular page or successful client-side rendering.
 */
import type { Announcement, Widget } from '@announceit/types';
import type { ChecklistItemStatus } from '@announceit/ui';

export type OnboardingStepId =
  | 'create-widget'
  | 'publish-announcement'
  | 'copy-embed'
  | 'install-embed'
  | 'verify-embed';

export interface OnboardingStepState {
  readonly id: OnboardingStepId;
  readonly status: ChecklistItemStatus;
}

export interface OnboardingProgressInput {
  readonly widgets: readonly Pick<Widget, 'id' | 'firstServedAt'>[];
  readonly announcements: readonly Pick<Announcement, 'widgetId' | 'published'>[];
  readonly copiedWidgetIds: readonly string[];
  readonly installedWidgetIds: readonly string[];
}

export interface OnboardingProgressState {
  /** Widget used for copy/install guidance. Newest unverified widget first. */
  readonly targetWidgetId: string | null;
  /** First widget factually served by the runtime, when one exists. */
  readonly verifiedWidgetId: string | null;
  readonly steps: readonly OnboardingStepState[];
  readonly complete: boolean;
}

const STEP_ORDER: readonly OnboardingStepId[] = [
  'create-widget',
  'publish-announcement',
  'copy-embed',
  'install-embed',
  'verify-embed',
];

/**
 * Derives ordered checklist state from real product data plus honest local progress.
 *
 * @param input - Widgets, announcements, and browser-local copy/install marks.
 * @returns Step states in display order. The first incomplete step is current;
 *   later steps stay incomplete so the sequence is explicit.
 */
export function deriveOnboardingProgress(input: OnboardingProgressInput): OnboardingProgressState {
  const target = input.widgets.find((widget) => widget.firstServedAt === null) ?? input.widgets[0];
  const verified = input.widgets.find((widget) => widget.firstServedAt !== null) ?? null;
  const widgetIds = new Set(input.widgets.map((widget) => widget.id));
  const hasWidget = input.widgets.length > 0;
  const hasPublishedAnnouncement = input.announcements.some(
    (announcement) => announcement.published && widgetIds.has(announcement.widgetId),
  );
  const isVerified = verified !== null;
  const copied = target ? input.copiedWidgetIds.includes(target.id) : false;
  const installed = target ? input.installedWidgetIds.includes(target.id) : false;

  const completion: Record<OnboardingStepId, boolean> = {
    'create-widget': hasWidget,
    'publish-announcement': hasPublishedAnnouncement,
    // Verification is stronger checklist evidence than local click state. It
    // means the runtime served an active payload to a browser-originated embed
    // request, not that a particular desired page is certainly installed.
    'copy-embed': isVerified || copied,
    'install-embed': isVerified || installed,
    'verify-embed': isVerified,
  };

  let blocked = false;
  const steps = STEP_ORDER.map((id) => {
    const complete = completion[id];
    const status: ChecklistItemStatus = complete ? 'complete' : blocked ? 'incomplete' : 'current';
    if (!complete) blocked = true;
    return { id, status };
  });

  return {
    targetWidgetId: target?.id ?? null,
    verifiedWidgetId: verified?.id ?? null,
    steps,
    complete: steps.every((step) => step.status === 'complete'),
  };
}
