/**
 * Unit tests for {@link useAnnouncementActions} feedback: successful
 * create/update confirmations must carry a "View live" link to the widget's
 * public runtime payload (mobile quick-publish safety), while failures surface
 * an error and no notice. The data layer is mocked; rendering uses a minimal
 * harness that displays the notice the same way the pages do.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Announcement } from '@announceit/types';
import { useAnnouncementActions } from './useAnnouncements.js';
import { createAnnouncement, updateAnnouncement } from './announcementsApi.js';
import { widgetRuntimeOrigin } from '../widgets/embed.js';

// The runtime origin is env-overridable; assert against the resolved value.
const origin = widgetRuntimeOrigin();

vi.mock('./announcementsApi.js', () => ({
  createAnnouncement: vi.fn(),
  updateAnnouncement: vi.fn(),
  deleteAnnouncement: vi.fn(),
  listAnnouncements: vi.fn(),
}));

afterEach(() => vi.clearAllMocks());

function announcement(widgetId: string): Announcement {
  return {
    id: 'a1',
    widgetId,
    title: 'T',
    content: 'C',
    published: true,
    startsAt: null,
    endsAt: null,
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

/** Harness exposing the hook: renders the notice and triggers the action. */
function Harness({ action }: { action: 'create' | 'update' }) {
  const actions = useAnnouncementActions(() => {});
  return (
    <div>
      {actions.notice ? <div data-testid="notice">{actions.notice}</div> : null}
      {actions.error ? <div data-testid="error">{actions.error}</div> : null}
      <button
        type="button"
        onClick={() => {
          if (action === 'create') {
            void actions.create({ widgetId: 'w1', title: 'T', content: 'C' });
          } else {
            void actions.update(
              { ...announcement('w9'), revision: 'shown-version' },
              { title: 'T2' },
            );
          }
        }}
      >
        go
      </button>
    </div>
  );
}

describe('useAnnouncementActions success confirmation', () => {
  it('confirms a create with a live-view link to the runtime payload', async () => {
    vi.mocked(createAnnouncement).mockResolvedValue(announcement('w1'));
    render(<Harness action="create" />);
    fireEvent.click(screen.getByRole('button', { name: 'go' }));

    await waitFor(() => expect(screen.getByTestId('notice')).toBeInTheDocument());
    expect(screen.getByTestId('notice')).toHaveTextContent('Announcement published.');
    const link = screen.getByRole('link', { name: 'View live' });
    expect(link).toHaveAttribute('href', `${origin}/widget/w1`);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer');
  });

  it('confirms an update with a live-view link', async () => {
    vi.mocked(updateAnnouncement).mockResolvedValue(announcement('w9'));
    render(<Harness action="update" />);
    fireEvent.click(screen.getByRole('button', { name: 'go' }));

    await waitFor(() => expect(screen.getByTestId('notice')).toBeInTheDocument());
    expect(screen.getByTestId('notice')).toHaveTextContent('Announcement saved.');
    expect(updateAnnouncement).toHaveBeenCalledWith('a1', { title: 'T2' }, 'shown-version');
    expect(screen.getByRole('link', { name: 'View live' })).toHaveAttribute(
      'href',
      `${origin}/widget/w9`,
    );
  });

  it('shows an error and no notice when the mutation fails', async () => {
    vi.mocked(createAnnouncement).mockRejectedValue(new Error('Network down'));
    render(<Harness action="create" />);
    fireEvent.click(screen.getByRole('button', { name: 'go' }));

    await waitFor(() => expect(screen.getByTestId('error')).toBeInTheDocument());
    expect(screen.getByTestId('error')).toHaveTextContent('Network down');
    expect(screen.queryByTestId('notice')).not.toBeInTheDocument();
  });
});
