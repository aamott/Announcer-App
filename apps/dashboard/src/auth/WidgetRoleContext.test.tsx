import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import type { Role } from '@announceit/types';
import { PermissionGate } from './PermissionGate.js';
import { StaticSessionProvider } from './SessionContext.js';
import { makeSession } from '../test/session.js';

const { listWidgetRoleAssignments } = vi.hoisted(() => ({
  listWidgetRoleAssignments: vi.fn(),
}));

vi.mock('@announceit/api-client', () => ({
  listWidgetRoleAssignments,
}));

vi.mock('./supabaseClient.js', () => ({
  getDashboardSupabase: () => ({}),
}));

const { WidgetRoleProvider } = await import('./WidgetRoleContext.js');
const membershipApi = await import('./widgetMembershipApi.js');

const capabilities = [
  { capability: 'announcement.create' as const, label: 'Create announcement' },
  { capability: 'widget.design.edit' as const, label: 'Customize design' },
  { capability: 'widget.config.edit' as const, label: 'Configure widget' },
  { capability: 'widget.delete' as const, label: 'Delete widget' },
  { capability: 'collaborator.manage' as const, label: 'Manage collaborators' },
];

const roleScenarios: ReadonlyArray<readonly [Role, readonly string[]]> = [
  [
    'owner',
    [
      'Create announcement',
      'Customize design',
      'Configure widget',
      'Delete widget',
      'Manage collaborators',
    ],
  ],
  ['editor', ['Create announcement', 'Customize design', 'Configure widget']],
  ['announcement_manager', ['Create announcement']],
  ['viewer', []],
];

function assignments(role: Role, widgetId = 'w1') {
  return [{ widgetId, role }];
}

function renderGates(widgetId = 'w1') {
  return render(
    <StaticSessionProvider value={makeSession()}>
      <WidgetRoleProvider widgetId={widgetId}>
        {capabilities.map(({ capability, label }) => (
          <PermissionGate key={capability} capability={capability}>
            <button>{label}</button>
          </PermissionGate>
        ))}
      </WidgetRoleProvider>
    </StaticSessionProvider>,
  );
}

beforeEach(() => {
  membershipApi.invalidateWidgetRoles();
  listWidgetRoleAssignments.mockReset();
});

describe('WidgetRoleProvider', () => {
  it.each(roleScenarios)('uses the resolved widget role for %s', async (role, visibleLabels) => {
    listWidgetRoleAssignments.mockResolvedValueOnce(assignments(role));
    renderGates();

    await waitFor(() => {
      for (const label of visibleLabels) {
        expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
      }
    });

    for (const { label } of capabilities) {
      const shouldBeVisible = visibleLabels.includes(label);
      if (shouldBeVisible) {
        expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
      } else {
        expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
      }
    }
    expect(listWidgetRoleAssignments).toHaveBeenCalledTimes(1);
  });

  it('fails closed before membership resolution completes', () => {
    listWidgetRoleAssignments.mockReturnValueOnce(new Promise(() => {}));
    renderGates();

    for (const { label } of capabilities) {
      expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
    }
  });

  it('fails closed when the account role load errors', async () => {
    listWidgetRoleAssignments.mockRejectedValueOnce(new Error('denied'));
    renderGates();

    await waitFor(() => expect(listWidgetRoleAssignments).toHaveBeenCalled());
    await waitFor(() => {
      for (const { label } of capabilities) {
        expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
      }
    });
  });

  it('fails closed when no accepted role exists for the widget', async () => {
    listWidgetRoleAssignments.mockResolvedValueOnce([]);
    renderGates();

    await waitFor(() => expect(listWidgetRoleAssignments).toHaveBeenCalled());
    await waitFor(() => {
      for (const { label } of capabilities) {
        expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
      }
    });
  });

  it('resolves different roles for different widgets from one account load', async () => {
    listWidgetRoleAssignments.mockResolvedValueOnce([
      { widgetId: 'w-editor', role: 'editor' },
      { widgetId: 'w-viewer', role: 'viewer' },
    ]);

    render(
      <StaticSessionProvider value={makeSession()}>
        <WidgetRoleProvider widgetId="w-editor">
          <PermissionGate capability="widget.design.edit">
            <button>Editor design action</button>
          </PermissionGate>
        </WidgetRoleProvider>
        <WidgetRoleProvider widgetId="w-viewer">
          <PermissionGate capability="widget.design.edit">
            <button>Viewer design action</button>
          </PermissionGate>
        </WidgetRoleProvider>
      </StaticSessionProvider>,
    );

    expect(await screen.findByRole('button', { name: 'Editor design action' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Viewer design action' })).not.toBeInTheDocument();
    expect(listWidgetRoleAssignments).toHaveBeenCalledTimes(1);
  });

  it('shares one account membership load across concurrent widget cards', async () => {
    listWidgetRoleAssignments.mockResolvedValueOnce([
      { widgetId: 'w1', role: 'owner' },
      { widgetId: 'w2', role: 'editor' },
      { widgetId: 'w3', role: 'viewer' },
    ]);

    render(
      <StaticSessionProvider value={makeSession()}>
        {['w1', 'w2', 'w3'].map((widgetId) => (
          <WidgetRoleProvider key={widgetId} widgetId={widgetId}>
            <PermissionGate capability="widget.view">
              <span>{widgetId} visible</span>
            </PermissionGate>
          </WidgetRoleProvider>
        ))}
      </StaticSessionProvider>,
    );

    expect(await screen.findByText('w1 visible')).toBeInTheDocument();
    expect(await screen.findByText('w2 visible')).toBeInTheDocument();
    expect(await screen.findByText('w3 visible')).toBeInTheDocument();
    expect(listWidgetRoleAssignments).toHaveBeenCalledTimes(1);
  });

  it('keeps billing account-scoped even without a widget role', () => {
    render(
      <StaticSessionProvider value={makeSession()}>
        <PermissionGate capability="billing.manage">
          <button>Manage billing</button>
        </PermissionGate>
      </StaticSessionProvider>,
    );

    expect(screen.getByRole('button', { name: 'Manage billing' })).toBeInTheDocument();
  });

  it('re-resolves after the shared role cache is invalidated', async () => {
    listWidgetRoleAssignments.mockResolvedValue(assignments('owner'));
    renderGates();
    expect(await screen.findByRole('button', { name: 'Delete widget' })).toBeInTheDocument();

    listWidgetRoleAssignments.mockResolvedValue(assignments('viewer'));
    act(() => membershipApi.invalidateWidgetRoles());

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Delete widget' })).not.toBeInTheDocument();
    });
    expect(listWidgetRoleAssignments).toHaveBeenCalledTimes(2);
  });
});
