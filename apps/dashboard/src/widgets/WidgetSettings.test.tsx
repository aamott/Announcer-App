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
  status: 'active',
  deletedAt: null,
  firstServedAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

function renderSettings(
  role: Role,
  handlers: { onRename?: () => void; onDelete?: () => void; onLifecycle?: () => void } = {},
  widgetOverride: Widget = widget,
) {
  const onRename = vi.fn(handlers.onRename);
  const onDelete = vi.fn(handlers.onDelete);
  const onLifecycle = vi.fn(handlers.onLifecycle);
  render(
    <>
      {withSession(
        <WidgetSettings
          widget={widgetOverride}
          onRename={onRename}
          onDelete={onDelete}
          onLifecycle={onLifecycle}
        />,
        {
          activeRole: role,
        },
      )}
    </>,
  );
  return { onRename, onDelete, onLifecycle };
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

  it('requires a two-step confirmation before deleting, with accurate soft-delete copy', () => {
    const { onDelete } = renderSettings('owner');
    // First click arms the confirmation; it does not delete yet.
    fireEvent.click(screen.getByRole('button', { name: 'Delete widget' }));
    expect(onDelete).not.toHaveBeenCalled();
    // The copy must describe the soft-delete contract: hidden + history
    // preserved + support-only restoration — never "permanent" hard deletion.
    expect(screen.getByText(/stop rendering this widget/i)).toBeInTheDocument();
    expect(screen.getAllByText(/history (is|are) preserved/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/support/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/permanently removes/i)).not.toBeInTheDocument();
    // Confirm.
    fireEvent.click(screen.getByRole('button', { name: 'Delete widget' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('offers unpublish + archive lifecycle actions for an active widget', () => {
    const { onLifecycle } = renderSettings('owner');
    fireEvent.click(screen.getByRole('button', { name: 'Unpublish to draft' }));
    expect(onLifecycle).toHaveBeenCalledWith('draft');
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    expect(onLifecycle).toHaveBeenCalledWith('archive');
  });

  it('offers restore for an archived widget and shows its status', () => {
    const { onLifecycle } = renderSettings('owner', {}, { ...widget, status: 'archived' });
    expect(screen.getByText('archived')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Restore to active' }));
    expect(onLifecycle).toHaveBeenCalledWith('activate');
  });

  it('offers publish for a draft widget', () => {
    const { onLifecycle } = renderSettings('owner', {}, { ...widget, status: 'draft' });
    fireEvent.click(screen.getByRole('button', { name: 'Publish widget' }));
    expect(onLifecycle).toHaveBeenCalledWith('activate');
  });

  it('hides lifecycle controls from non-owner collaborators', () => {
    renderSettings('editor');
    expect(screen.queryByRole('button', { name: 'Unpublish to draft' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument();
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
