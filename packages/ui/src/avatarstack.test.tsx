import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AvatarStack, avatarInitials } from './components/AvatarStack.js';

afterEach(() => {
  cleanup();
});

const PEOPLE = [
  { name: 'Maya Rivera' },
  { name: 'Sam Rivera' },
  { name: 'Ruth Calloway' },
  { name: 'Jo Example' },
  { name: 'Pat Lee' },
];

describe('avatarInitials', () => {
  it('derives initials from first and last words', () => {
    expect(avatarInitials('Maya Rivera')).toBe('MR');
    expect(avatarInitials('ruth calloway')).toBe('RC');
    expect(avatarInitials('Jo')).toBe('J');
    expect(avatarInitials('  Single   Spaces  Inside  ')).toBe('SI');
    expect(avatarInitials('')).toBe('?');
  });
});

describe('AvatarStack', () => {
  it('exposes each person by name on their avatar', () => {
    render(<AvatarStack people={PEOPLE.slice(0, 3)} />);

    expect(screen.getByRole('img', { name: 'Maya Rivera' }).textContent).toBe('MR');
    expect(screen.getByRole('img', { name: 'Sam Rivera' }).textContent).toBe('SR');
    expect(screen.getByRole('img', { name: 'Ruth Calloway' }).textContent).toBe('RC');
    expect(screen.getByRole('list')).toBeTruthy();
  });

  it('caps visible avatars and names the overflow people in the "+N" avatar', () => {
    render(<AvatarStack people={PEOPLE} max={3} />);

    expect(screen.queryByRole('img', { name: 'Jo Example' })).toBeNull();
    const overflow = screen.getByRole('img', { name: '2 more: Jo Example, Pat Lee' });
    expect(overflow.textContent).toBe('+2');
  });

  it('shows everyone when count is within max', () => {
    render(<AvatarStack people={PEOPLE.slice(0, 3)} max={4} />);
    expect(screen.queryByText(/^\+/)).toBeNull();
  });

  it('renders nothing for an empty list', () => {
    const { container } = render(<AvatarStack people={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('applies tone washes from the semantic slots, cycling by default', () => {
    render(<AvatarStack people={PEOPLE.slice(0, 2)} />);
    expect(screen.getByRole('img', { name: 'Maya Rivera' }).className).toContain(
      'bg-primary-subtle',
    );
    expect(screen.getByRole('img', { name: 'Sam Rivera' }).className).toContain(
      'bg-success-subtle',
    );
  });

  it('honors an explicit per-person tone and the overflow neutral tone', () => {
    render(
      <AvatarStack
        people={[
          { name: 'Maya Rivera', tone: 'danger' },
          { name: 'Sam Rivera' },
          { name: 'Ruth Calloway' },
          { name: 'Jo Example' },
        ]}
        max={1}
      />,
    );
    expect(screen.getByRole('img', { name: 'Maya Rivera' }).className).toContain(
      'bg-danger-subtle',
    );
    expect(screen.getByRole('img', { name: /^3 more:/ }).className).toContain('bg-surface');
  });
});
