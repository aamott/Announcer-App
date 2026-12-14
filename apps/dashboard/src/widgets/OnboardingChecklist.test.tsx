import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Announcement, Widget } from '@announceit/types';
import { OnboardingChecklist } from './OnboardingChecklist.js';

function widget(firstServedAt: string | null = null): Widget {
  return {
    id: 'w1',
    ownerId: 'u1',
    type: 'announcement',
    name: 'Product updates',
    config: { themeId: 'default', tokens: {}, customCss: null, maxItems: null },
    status: 'active',
    deletedAt: null,
    firstServedAt,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function announcement(published: boolean): Announcement {
  return {
    id: 'a1',
    widgetId: 'w1',
    title: 'Launch',
    content: 'We launched.',
    published,
    startsAt: null,
    endsAt: null,
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

function renderChecklist(
  widgets: Widget[],
  announcements: Announcement[],
  onCreateWidget = vi.fn(async (name: string) => ({ ...widget(), id: 'w-new', name })),
  canPublishAnywhere = true,
) {
  return render(
    <MemoryRouter>
      <OnboardingChecklist
        widgets={widgets}
        announcements={announcements}
        canPublishAnywhere={canPublishAnywhere}
        onCreateWidget={onCreateWidget}
      />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('OnboardingChecklist', () => {
  it('shows the compact progress header with a 4-step total', () => {
    renderChecklist([], []);

    expect(screen.getByText('Get your widget live')).toBeInTheDocument();
    expect(screen.getByText('0 of 4')).toBeInTheDocument();
    expect(screen.getByText('usually 5–8 min')).toBeInTheDocument();
  });

  it('starts no-widget users at an inline creation form, not a modal or redirect', () => {
    renderChecklist([], []);

    expect(screen.getByLabelText('What should we call it?')).toBeInTheDocument();
    expect(screen.getByText('Create your widget').closest('li')).toHaveAttribute(
      'aria-current',
      'step',
    );
    // Type is stated as a caption, not an input.
    expect(screen.getByText('Announcement')).toBeInTheDocument();
  });

  it('creates a widget inline and hands straight into guided setup', async () => {
    const onCreateWidget = vi.fn(async (name: string) => ({ ...widget(), id: 'w-new', name }));
    renderChecklist([], [], onCreateWidget);

    fireEvent.change(screen.getByLabelText('What should we call it?'), {
      target: { value: '  Store banner  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create widget' }));

    await waitFor(() => expect(onCreateWidget).toHaveBeenCalledWith('Store banner'));
  });

  it('surfaces creation failures inline instead of swallowing them', async () => {
    const onCreateWidget = vi.fn(async () => {
      throw new Error('Widget limit reached');
    });
    renderChecklist([], [], onCreateWidget);

    fireEvent.change(screen.getByLabelText('What should we call it?'), {
      target: { value: 'Store banner' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create widget' }));

    expect(await screen.findByText('Widget limit reached')).toBeInTheDocument();
  });

  it('runs publish and install as parallel tracks deep-linking out, never duplicating setup UI', () => {
    renderChecklist([widget()], []);

    expect(screen.getByRole('link', { name: 'Write announcement' })).toHaveAttribute(
      'href',
      '/content?create=1',
    );
    expect(screen.getByRole('link', { name: 'Open guided setup' })).toHaveAttribute(
      'href',
      '/widgets/w1/setup',
    );
    // Install/verify never duplicate snippet copy or verification affordances.
    expect(screen.queryByRole('button', { name: /copy/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /check again/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Embed code')).not.toBeInTheDocument();
  });

  it('offers Callout content editing when Callout publication is incomplete', () => {
    const calloutWidget: Widget = {
      ...widget(),
      type: 'callout',
      config: {
        themeId: 'default',
        tokens: {},
        customCss: null,
        maxItems: null,
        callout: { heading: '', body: '', linkLabel: '', linkUrl: '' },
      },
    };
    renderChecklist([calloutWidget], [], undefined, false);

    expect(screen.getByText('Add your first Callout')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit Callout content' })).toHaveAttribute(
      'href',
      '/widgets/w1',
    );
    expect(screen.queryByRole('link', { name: 'Write announcement' })).not.toBeInTheDocument();
  });

  it('moves Callout onboarding forward when saved Callout copy exists', () => {
    const calloutWidget: Widget = {
      ...widget(),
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
    };
    renderChecklist([calloutWidget], [], undefined, false);

    expect(screen.getByText('“Store hours”')).toBeInTheDocument();
    expect(screen.getByText('Put it on your website').closest('li')).toHaveAttribute(
      'aria-current',
      'step',
    );
    expect(screen.getByText('Add your first Callout').closest('li')).not.toHaveAttribute(
      'aria-current',
      'step',
    );
  });

  it('uses a feed-specific action for Blog and FAQ rather than an Announcement CTA', () => {
    const blogWidget: Widget = { ...widget(), type: 'blog' };
    renderChecklist([blogWidget], []);

    expect(screen.getByText('Publish your first post')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Write post' })).toHaveAttribute(
      'href',
      '/content?create=1&widget=w1',
    );
  });

  it('marks publish parallel with install while both are unfinished', () => {
    renderChecklist([widget()], []);

    expect(screen.getByText('Parallel with step 2')).toBeInTheDocument();
  });

  it('shows verification as the passive final step once install has progress', () => {
    window.localStorage.setItem(
      'announceit:onboarding-embed-progress:v1',
      JSON.stringify({ copiedWidgetIds: ['w1'] }),
    );
    renderChecklist([widget()], [announcement(true)]);

    expect(screen.getByText('Confirm it’s live').closest('li')).toHaveAttribute(
      'aria-current',
      'step',
    );
    expect(screen.getByText(/verifies the first browser serve automatically/)).toBeInTheDocument();
  });

  it('collapses completed steps into one-line summaries', () => {
    renderChecklist([widget()], [announcement(true)]);

    expect(screen.getByText('Product updates')).toBeInTheDocument();
    expect(screen.getByText('“Launch”')).toBeInTheDocument();
    expect(screen.getAllByText('Done').length).toBeGreaterThanOrEqual(2);
  });

  it('disappears once any widget has factually been served', () => {
    const { container } = renderChecklist([widget('2026-02-01T12:00:00Z')], [announcement(true)]);

    expect(container).toBeEmptyDOMElement();
  });

  it('warns visibly when onboarding data fails to load', () => {
    render(
      <MemoryRouter>
        <OnboardingChecklist
          widgets={[widget()]}
          announcements={[]}
          error="Announcements unavailable"
          canPublishAnywhere
          onCreateWidget={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Some onboarding data could not be loaded')).toBeInTheDocument();
    expect(screen.getByText(/Announcements unavailable/)).toBeInTheDocument();
  });
});
