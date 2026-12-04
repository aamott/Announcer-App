import { describe, expect, it } from 'vitest';
import { deriveOnboardingProgress } from './onboardingProgress.js';

function stepStatuses(input: Parameters<typeof deriveOnboardingProgress>[0]) {
  return Object.fromEntries(
    deriveOnboardingProgress(input).steps.map((step) => [step.id, step.status]),
  );
}

describe('deriveOnboardingProgress', () => {
  it('starts at widget creation when the account has no widgets', () => {
    expect(
      stepStatuses({
        widgets: [],
        announcements: [],
        copiedWidgetIds: [],
        installedWidgetIds: [],
      }),
    ).toEqual({
      'create-widget': 'current',
      'publish-announcement': 'incomplete',
      'copy-embed': 'incomplete',
      'install-embed': 'incomplete',
      'verify-embed': 'incomplete',
    });
  });

  it('requires a published announcement before copy/install become current', () => {
    const statuses = stepStatuses({
      widgets: [{ id: 'w1', firstServedAt: null }],
      announcements: [{ widgetId: 'w1', published: false }],
      copiedWidgetIds: [],
      installedWidgetIds: [],
    });

    expect(statuses['create-widget']).toBe('complete');
    expect(statuses['publish-announcement']).toBe('current');
    expect(statuses['copy-embed']).toBe('incomplete');
  });

  it('uses browser-local copy/install progress without treating it as verification', () => {
    const result = deriveOnboardingProgress({
      widgets: [{ id: 'w1', firstServedAt: null }],
      announcements: [{ widgetId: 'w1', published: true }],
      copiedWidgetIds: ['w1'],
      installedWidgetIds: ['w1'],
    });
    const statuses = Object.fromEntries(result.steps.map((step) => [step.id, step.status]));

    expect(statuses['copy-embed']).toBe('complete');
    expect(statuses['install-embed']).toBe('complete');
    expect(statuses['verify-embed']).toBe('current');
    expect(result.complete).toBe(false);
  });

  it('marks the full flow complete when firstServedAt is factual evidence', () => {
    const result = deriveOnboardingProgress({
      widgets: [{ id: 'w1', firstServedAt: '2026-02-01T12:00:00Z' }],
      announcements: [{ widgetId: 'w1', published: true }],
      copiedWidgetIds: [],
      installedWidgetIds: [],
    });

    expect(result.complete).toBe(true);
    expect(result.verifiedWidgetId).toBe('w1');
    expect(result.steps.every((step) => step.status === 'complete')).toBe(true);
  });

  it('still asks for published content if an empty embed was served first', () => {
    const result = deriveOnboardingProgress({
      widgets: [{ id: 'w1', firstServedAt: '2026-02-01T12:00:00Z' }],
      announcements: [],
      copiedWidgetIds: [],
      installedWidgetIds: [],
    });
    const statuses = Object.fromEntries(result.steps.map((step) => [step.id, step.status]));

    expect(result.complete).toBe(false);
    expect(statuses['publish-announcement']).toBe('current');
    expect(statuses['verify-embed']).toBe('complete');
  });
});
