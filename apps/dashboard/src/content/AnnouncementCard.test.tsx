import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { Announcement, Role } from '@announceit/types';
import type { ReactNode } from 'react';
import { withSession } from '../test/session.js';
import { AnnouncementCard } from './AnnouncementCard.js';

const announcement: Announcement = {
  id: 'a1',
  widgetId: 'w1',
  title: 'Launch day',
  content: 'We shipped it.',
  published: true,
  startsAt: null,
  endsAt: null,
  sortOrder: 0,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

function renderCard(role: Role, withWidget = false) {
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  const ui: ReactNode = (
    <MemoryRouter>
      <AnnouncementCard
        announcement={announcement}
        widgetName={withWidget ? 'Product updates' : undefined}
        widgetHref={withWidget ? '/widgets/w1/content' : undefined}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    </MemoryRouter>
  );
  render(<>{withSession(ui, { activeRole: role })}</>);
  return { onEdit, onDelete };
}

afterEach(() => vi.clearAllMocks());

describe('AnnouncementCard', () => {
  it('shows a published badge and content', () => {
    renderCard('owner');
    expect(screen.getByText('Published')).toBeInTheDocument();
    expect(screen.getByText('We shipped it.')).toBeInTheDocument();
  });

  it('lets an announcement_manager edit and delete (two-step)', () => {
    const { onEdit, onDelete } = renderCard('announcement_manager');
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(onEdit).toHaveBeenCalledWith(announcement);

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDelete).not.toHaveBeenCalled(); // first click arms the confirm
    fireEvent.click(screen.getByRole('button', { name: 'Delete announcement' }));
    expect(onDelete).toHaveBeenCalledWith(announcement);
  });

  it('hides edit and delete from a viewer (role gating)', () => {
    renderCard('viewer');
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('links to the owning widget when widget info is supplied', () => {
    renderCard('owner', true);
    const link = screen.getByRole('link', { name: 'Product updates' });
    expect(link).toHaveAttribute('href', '/widgets/w1/content');
  });
});
