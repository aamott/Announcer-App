import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { Role, Widget } from '@announceit/types';
import { withSession } from '../test/session.js';
import { WidgetSettings } from './WidgetSettings.js';

const widget: Widget = {
  id: 'w1',
  ownerId: 'u1',
  type: 'announcement',
  name: 'Product updates',
  config: { themeId: 'default', tokens: {}, customCss: null, maxItems: null },
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

function renderSettings(
  role: Role,
  handlers: { onRename?: () => void; onDelete?: () => void } = {},
) {
  const onRename = vi.fn(handlers.onRename);
  const onDelete = vi.fn(handlers.onDelete);
  render(
    <>
      {withSession(<WidgetSettings widget={widget} onRename={onRename} onDelete={onDelete} />, {
        activeRole: role,
      })}
    </>,
  );
  return { onRename, onDelete };
}

afterEach(() => vi.clearAllMocks());

describe('WidgetSettings', () => {
  it('lets an owner rename the widget', () => {
    const { onRename } = renderSettings('owner');
    const input = screen.getByLabelText('Name');
    fireEvent.change(input, { target: { value: 'Renamed feed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
    expect(onRename).toHaveBeenCalledWith('Renamed feed');
  });

  it('shows the embed code', () => {
    renderSettings('owner');
    const embed = screen.getByLabelText('Embed code') as HTMLTextAreaElement;
    expect(embed.value).toContain('w1');
  });

  it('requires a two-step confirmation before deleting', () => {
    const { onDelete } = renderSettings('owner');
    // First click arms the confirmation; it does not delete yet.
    fireEvent.click(screen.getByRole('button', { name: 'Delete widget' }));
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.getByText(/permanently removes the widget/)).toBeInTheDocument();
    // Confirm.
    fireEvent.click(screen.getByRole('button', { name: 'Delete widget' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('hides rename and delete from a viewer (role gating)', () => {
    renderSettings('viewer');
    expect(screen.getByLabelText('Name')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save name' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete widget' })).not.toBeInTheDocument();
  });

  it('hides delete from an editor but allows rename', () => {
    renderSettings('editor');
    expect(screen.getByRole('button', { name: 'Save name' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete widget' })).not.toBeInTheDocument();
  });

  it('hides owner and editor settings actions from an announcement manager', () => {
    renderSettings('announcement_manager');
    expect(screen.getByLabelText('Name')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save name' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete widget' })).not.toBeInTheDocument();
  });
});
