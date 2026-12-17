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
      }),
    ).toEqual({
      'create-widget': 'current',
      'publish-announcement': 'incomplete',
      'install-embed': 'incomplete',
      'verify-embed': 'incomplete',
    });
  });

  it('makes publish and install parallel current tracks once a widget exists', () => {
    const statuses = stepStatuses({
      widgets: [{ id: 'w1', firstServedAt: null }],
      announcements: [],
      copiedWidgetIds: [],
    });

    expect(statuses['create-widget']).toBe('complete');
    expect(statuses['publish-announcement']).toBe('current');
    expect(statuses['install-embed']).toBe('current');
    expect(statuses['verify-embed']).toBe('incomplete');
  });

  it('counts non-empty saved Callout copy as publish evidence', () => {
    const result = deriveOnboardingProgress({
      widgets: [
        {
          id: 'w1',
          firstServedAt: null,
          type: 'callout',
          config: {
            themeId: 'default',
            tokens: {},
            customCss: null,
            maxItems: null,
            callout: {
              heading: 'Store hours',
              body: 'Open until 8 PM',
              linkLabel: '',
              linkUrl: '',
            },
          },
        },
      ],
      announcements: [],
      copiedWidgetIds: [],
    });
    const statuses = Object.fromEntries(result.steps.map((step) => [step.id, step.status]));

    expect(statuses['publish-announcement']).toBe('complete');
    expect(statuses['install-embed']).toBe('current');
  });

  it('treats browser-local copy as honest install progress but never verification', () => {
    const result = deriveOnboardingProgress({
      widgets: [{ id: 'w1', firstServedAt: null }],
      announcements: [{ widgetId: 'w1', published: true }],
      copiedWidgetIds: ['w1'],
    });
    const statuses = Object.fromEntries(result.steps.map((step) => [step.id, step.status]));

    expect(statuses['install-embed']).toBe('complete');
    expect(statuses['verify-embed']).toBe('current');
    expect(result.complete).toBe(false);
  });

  it('marks the full flow complete when firstServedAt is factual evidence', () => {
    const result = deriveOnboardingProgress({
      widgets: [{ id: 'w1', firstServedAt: '2026-02-01T12:00:00Z' }],
      announcements: [{ widgetId: 'w1', published: true }],
      copiedWidgetIds: [],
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
    });
    const statuses = Object.fromEntries(result.steps.map((step) => [step.id, step.status]));

    expect(result.complete).toBe(false);
    expect(statuses['publish-announcement']).toBe('current');
    expect(statuses['verify-embed']).toBe('complete');
  });

  it('verification alone completes the install track even without a local copy mark', () => {
    const statuses = stepStatuses({
      widgets: [{ id: 'w1', firstServedAt: '2026-02-01T12:00:00Z' }],
      announcements: [{ widgetId: 'w1', published: true }],
      copiedWidgetIds: [],
    });

    expect(statuses['install-embed']).toBe('complete');
  });
});
