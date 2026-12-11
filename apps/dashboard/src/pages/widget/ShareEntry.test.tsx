import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { CollaboratorView } from '@announceit/types';

const sharingMocks = vi.hoisted(() => ({
  fetchCollaborators: vi.fn(),
}));

vi.mock('../../sharing/sharingApi.js', () => sharingMocks);

const { ShareEntry } = await import('./ShareEntry.js');

function person(index: number): CollaboratorView {
  return {
    userId: `user-${index}`,
    email: `person${index}@example.com`,
    displayName: `Person ${index}`,
    role: 'viewer',
    accepted: true,
    invitedAt: '2026-01-01T00:00:00.000Z',
    acceptedAt: '2026-01-02T00:00:00.000Z',
    isOwner: false,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ShareEntry', () => {
  it('reports the truthful overflow count for rosters larger than the visible avatars', async () => {
    sharingMocks.fetchCollaborators.mockResolvedValue({
      widgetId: 'w1',
      collaborators: [1, 2, 3, 4, 5].map(person),
      collaboratorCount: 5,
      collaboratorLimit: null,
      canInvite: true,
    });

    render(<ShareEntry widgetId="w1" onOpen={vi.fn()} />);

    expect(await screen.findByText('+2')).toBeInTheDocument();
    expect(screen.getByTitle('Person 4, Person 5')).toBeInTheDocument();
  });
});
