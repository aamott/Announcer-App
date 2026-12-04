import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import type { MembershipView, Role } from '@announceit/types';
import { PermissionGate } from './PermissionGate.js';
import { StaticSessionProvider } from './SessionContext.js';
import { makeSession } from '../test/session.js';

const { apiGet } = vi.hoisted(() => ({ apiGet: vi.fn() }));

vi.mock('../api/client.js', () => ({
  api: { get: apiGet },
}));

const { WidgetRoleProvider } = await import('./WidgetRoleContext.js');

const capabilities = [
  { capability: 'announcement.create' as const, label: 'Create announcement' },
  { capability: 'widget.design.edit' as const, label: 'Customize design' },
  { capability: 'widget.delete' as const, label: 'Delete widget' },
];

const roleScenarios: ReadonlyArray<readonly [Role, readonly string[]]> = [
  ['owner', ['Create announcement', 'Customize design', 'Delete widget']],
  ['editor', ['Create announcement', 'Customize design']],
  ['announcement_manager', ['Create announcement']],
  ['viewer', []],
];

function membership(role: Role): MembershipView {
  return {
    widgetId: 'w1',
    isOwner: role === 'owner',
    role,
    accepted: true,
    pending: false,
  };
}

function renderGates() {
  return render(
    <StaticSessionProvider value={makeSession()}>
      <WidgetRoleProvider widgetId="w1">
        {capabilities.map(({ capability, label }) => (
          <PermissionGate key={capability} capability={capability}>
            <button>{label}</button>
          </PermissionGate>
        ))}
      </WidgetRoleProvider>
    </StaticSessionProvider>,
  );
}

describe('WidgetRoleProvider', () => {
  it.each(roleScenarios)('uses the worker membership role for %s', async (role, visibleLabels) => {
    apiGet.mockResolvedValueOnce(membership(role));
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
    expect(apiGet).toHaveBeenCalledWith('/widgets/w1/membership');
  });

  it('fails closed before membership resolution completes', () => {
    apiGet.mockReturnValueOnce(new Promise(() => {}));
    renderGates();

    for (const { label } of capabilities) {
      expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
    }
  });

  it('fails closed for an unaccepted invitation', async () => {
    apiGet.mockResolvedValueOnce({ ...membership('editor'), accepted: false, pending: true });
    renderGates();

    await waitFor(() => expect(apiGet).toHaveBeenCalled());
    for (const { label } of capabilities) {
      expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
    }
  });
});
