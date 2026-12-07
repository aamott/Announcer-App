import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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

function renderChecklist(widgets: Widget[], announcements: Announcement[]) {
  return render(
    <MemoryRouter>
      <OnboardingChecklist
        widgets={widgets}
        announcements={announcements}
        canPublishAnywhere
        onRefresh={vi.fn()}
      />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn(async () => undefined) },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('OnboardingChecklist', () => {
  it('starts no-widget users at widget creation with an accessible current step', () => {
    renderChecklist([], []);

    expect(screen.getByRole('link', { name: 'Create a widget' })).toHaveAttribute(
      'href',
      '/widgets',
    );
    const title = screen.getAllByText('Create a widget')[0];
    expect(title?.closest('li')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText('Current:')).toBeInTheDocument();
  });

  it('uses the fixed content deep link after a widget exists', () => {
    renderChecklist([widget()], []);

    expect(screen.getByRole('link', { name: 'Publish an announcement' })).toHaveAttribute(
      'href',
      '/content?create=1',
    );
  });

  it('tracks copy and install honestly before automatic verification', async () => {
    renderChecklist([widget()], [announcement(true)]);

    expect(screen.getByLabelText('Embed code')).toBeInTheDocument();
    expect(screen.getByText(/Copy progress is remembered on this device only/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy embed code' }));

    expect(await screen.findByRole('button', { name: 'Mark as installed' })).toBeInTheDocument();
    expect(screen.getByText('WordPress:')).toBeInTheDocument();
    expect(screen.getByText('Webflow:')).toBeInTheDocument();
    expect(screen.getByText('Squarespace:')).toBeInTheDocument();
    expect(screen.getByText('Wix:')).toBeInTheDocument();
    expect(screen.getByText('Shopify:')).toBeInTheDocument();
    expect(screen.getByText('Plain HTML:')).toBeInTheDocument();
    expect(screen.getByText('Something else:')).toBeInTheDocument();
    expect(screen.getByText(/self-reported progress step/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mark as installed' }));
    expect(await screen.findByRole('button', { name: 'Check again' })).toBeInTheDocument();
    expect(screen.queryByText('Embed serve verified')).not.toBeInTheDocument();
  });

  it('disappears once any widget has factually been served', () => {
    const { container } = renderChecklist([widget('2026-02-01T12:00:00Z')], [announcement(true)]);

    expect(container).toBeEmptyDOMElement();
  });
});
