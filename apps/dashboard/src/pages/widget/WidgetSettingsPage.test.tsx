/**
 * WidgetSettingsPage tests (plan:widget-settings-page).
 *
 * Covers the acceptance-critical behavior at the page level: section rendering
 * by role (owner gets Lifecycle & danger; editors get General + Install only;
 * viewers/announcement managers get the read-only variant), and the mutation
 * flows — rename, the optimistic merged config save, lifecycle, delete
 * with its accurate soft-delete copy, and the dedicated transfer-ownership
 * dialog. Hook-level data seams are mocked; role resolution stays REAL through
 * the StaticWidgetRolesProvider map so gating matches production.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Role, Widget } from '@announceit/types';
import { withSession } from '../../test/session.js';
import type { WidgetState } from '../../widgets/useWidgets.js';

// ---- Controlled hook + mutation seams --------------------------------------

let widgetState: WidgetState;
vi.mock('../../widgets/useWidgets.js', () => ({
  useWidget: () => widgetState,
}));

const mutations = {
  renameWidget: vi.fn(async (_id: string, _name: string) => widgetState.widget as Widget),
  updateWidgetConfig: vi.fn(
    async (_id: string, patch: Partial<Widget['config']>, baseConfig: Widget['config']) => {
      if (!widgetState.widget) throw new Error('no widget');
      return { ...widgetState.widget, config: { ...baseConfig, ...patch } };
    },
  ),
  changeWidgetLifecycle: vi.fn(async (_id: string, _action: string) => {}),
  deleteWidget: vi.fn(async (_id: string) => {}),
};
vi.mock('../../widgets/widgetsApi.js', () => ({
  renameWidget: (id: string, name: string) => mutations.renameWidget(id, name),
  updateWidgetConfig: (
    id: string,
    patch: Partial<Widget['config']>,
    baseConfig: Widget['config'],
  ) => mutations.updateWidgetConfig(id, patch, baseConfig),
  changeWidgetLifecycle: (id: string, action: string) =>
    mutations.changeWidgetLifecycle(id, action),
  deleteWidget: (id: string) => mutations.deleteWidget(id),
}));

const OWNER_ROW = {
  userId: 'u-owner',
  email: 'owner@example.com',
  displayName: 'Owner Olive',
  role: 'owner' as const,
  accepted: true,
  invitedAt: '',
  acceptedAt: null,
  isOwner: true,
};
const EDITOR_ROW = {
  userId: 'u-editor',
  email: 'ed@example.com',
  displayName: 'Ed',
  role: 'editor' as const,
  accepted: true,
  invitedAt: '',
  acceptedAt: '2026-01-02T00:00:00.000Z',
  isOwner: false,
};
const PENDING_ROW = {
  userId: 'u-pending',
  email: 'pending@example.com',
  displayName: null,
  role: 'viewer' as const,
  accepted: false,
  invitedAt: '',
  acceptedAt: null,
  isOwner: false,
};

const sharing = {
  fetchCollaborators: vi.fn(async (_widgetId: string) => ({
    widgetId: 'w1',
    collaborators: [OWNER_ROW, EDITOR_ROW, PENDING_ROW],
    collaboratorCount: 2,
    collaboratorLimit: 5,
    canInvite: true,
  })),
  transferOwnership: vi.fn(async (_widgetId: string, _userId: string) => ({
    widgetId: 'w1',
    collaborators: [OWNER_ROW],
    collaboratorCount: 0,
    collaboratorLimit: 5,
    canInvite: true,
  })),
};
vi.mock('../../sharing/sharingApi.js', () => ({
  fetchCollaborators: (widgetId: string) => sharing.fetchCollaborators(widgetId),
  transferOwnership: (widgetId: string, userId: string) =>
    sharing.transferOwnership(widgetId, userId),
}));

const { WidgetSettingsPage } = await import('./WidgetSettingsPage.js');

// ---- Fixtures ----------------------------------------------------------------

function makeWidget(overrides: Partial<Widget> = {}): Widget {
  return {
    id: 'w1',
    ownerId: '00000000-0000-0000-0000-000000000001',
    type: 'announcement',
    name: 'Holiday Sale Banner',
    config: {
      themeId: 'default',
      tokens: { accent: 'red' },
      customCss: '.x{}',
      maxItems: null,
      restrictedMessage: null,
    },
    status: 'active',
    deletedAt: null,
    firstServedAt: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
    ...overrides,
  };
}

function stateFor(widget: Widget | null): WidgetState {
  return {
    widget,
    loading: false,
    error: null,
    reload: vi.fn(),
    refresh: vi.fn(),
    setWidget: vi.fn(),
  };
}

function renderPage(role: Role) {
  return render(
    withSession(
      <MemoryRouter initialEntries={['/widgets/w1/settings']}>
        <Routes>
          <Route path="/widgets/:widgetId/settings" element={<WidgetSettingsPage />} />
          <Route path="/widgets" element={<div>widgets list</div>} />
        </Routes>
      </MemoryRouter>,
      { activeRole: role },
    ),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  widgetState = stateFor(makeWidget());
});

describe('WidgetSettingsPage — section rendering by role', () => {
  it('renders every section for an owner', () => {
    renderPage('owner');
    expect(screen.getByRole('heading', { name: 'General' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Install' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'People' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Lifecycle & danger' })).toBeInTheDocument();
  });

  it('shows General + Install but no Lifecycle & danger for an editor', () => {
    renderPage('editor');
    expect(screen.getByRole('heading', { name: 'General' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Install' })).toBeInTheDocument();
    // Lifecycle & danger is absent from the DOM — never merely disabled.
    expect(screen.queryByRole('heading', { name: 'Lifecycle & danger' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete widget…' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Transfer ownership…' })).not.toBeInTheDocument();
    // The editor still gets working edit controls.
    expect(screen.getByLabelText('Widget name')).toBeEnabled();
    expect(screen.getByLabelText('Approved websites')).toBeDisabled();
    expect(screen.getByText(/Only the widget owner can edit this list/)).toBeInTheDocument();
  });

  it('degrades to read-only explanations for a viewer', () => {
    renderPage('viewer');
    expect(screen.getByLabelText('Widget name')).toBeDisabled();
    expect(screen.queryByLabelText('Items shown at once')).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Item count' })).toBeInTheDocument();
    expect(screen.getByLabelText('Restricted message')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save name' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Lifecycle & danger' })).not.toBeInTheDocument();
    expect(screen.getByText(/can view but not change/i)).toBeInTheDocument();
  });

  it('degrades to read-only for an announcement manager', () => {
    renderPage('announcement_manager');
    expect(screen.getByLabelText('Widget name')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save name' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Lifecycle & danger' })).not.toBeInTheDocument();
  });

  it('never renders a People invite control — only the signpost to Share', () => {
    renderPage('owner');
    expect(screen.queryByLabelText('Email address')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Send invite' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Share' })).toHaveAttribute(
      'href',
      '/widgets/w1?share=1',
    );
  });
});

describe('WidgetSettingsPage — General mutations', () => {
  it('renames the widget through the typed rename path', async () => {
    renderPage('owner');
    fireEvent.change(screen.getByLabelText('Widget name'), {
      target: { value: 'Spring Sale Banner' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
    await waitFor(() =>
      expect(mutations.renameWidget).toHaveBeenCalledWith('w1', 'Spring Sale Banner'),
    );
    await waitFor(() => expect(screen.getByText('Widget name saved.')).toBeInTheDocument());
  });

  it('surfaces rename failures loudly and keeps dirty state', async () => {
    mutations.renameWidget.mockRejectedValueOnce(new Error('RLS denied'));
    renderPage('owner');
    const input = screen.getByLabelText('Widget name');
    fireEvent.change(input, { target: { value: 'Broken rename' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }));
    await waitFor(() => expect(screen.getByText('RLS denied')).toBeInTheDocument());
    // The unsaved input survives the error — no silent reset.
    expect((input as HTMLInputElement).value).toBe('Broken rename');
  });

  it('saves restricted message with the loaded config as its optimistic base', async () => {
    renderPage('owner');
    fireEvent.change(screen.getByLabelText('Restricted message'), {
      target: { value: 'Back soon.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save configuration' }));
    await waitFor(() =>
      expect(mutations.updateWidgetConfig).toHaveBeenCalledWith(
        'w1',
        {
          restrictedMessage: 'Back soon.',
        },
        makeWidget().config,
      ),
    );
  });

  it('normalizes and saves approved website hosts through the merged config path', async () => {
    const config = { ...makeWidget().config, allowedDomains: ['old.example.com'] };
    widgetState = stateFor(makeWidget({ config }));
    renderPage('owner');
    fireEvent.change(screen.getByLabelText('Approved websites'), {
      target: {
        value: 'https://Example.com/shop\nwww.example.com, https://sub.example.com/path',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save configuration' }));

    await waitFor(() =>
      expect(mutations.updateWidgetConfig).toHaveBeenCalledWith(
        'w1',
        { allowedDomains: ['example.com', 'www.example.com', 'sub.example.com'] },
        config,
      ),
    );
  });

  it('rejects invalid and over-limit approved website lists without saving', () => {
    renderPage('owner');
    const websites = screen.getByLabelText('Approved websites');
    fireEvent.change(websites, { target: { value: 'good.example.com, bad domain' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid website entries (bad domain).');
    expect(screen.getByRole('button', { name: 'Save configuration' })).toBeDisabled();
    expect(mutations.updateWidgetConfig).not.toHaveBeenCalled();

    fireEvent.change(websites, {
      target: {
        value: Array.from({ length: 21 }, (_, index) => `site${index}.example.com`).join('\n'),
      },
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/no more than 20 websites/i);
    expect(screen.getByRole('button', { name: 'Save configuration' })).toBeDisabled();
    expect(mutations.updateWidgetConfig).not.toHaveBeenCalled();
  });

  it('keeps editor configuration saves available without allowing domain changes', async () => {
    renderPage('editor');
    fireEvent.change(screen.getByLabelText('Restricted message'), {
      target: { value: 'Back soon.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save configuration' }));
    await waitFor(() =>
      expect(mutations.updateWidgetConfig).toHaveBeenCalledWith(
        'w1',
        { restrictedMessage: 'Back soon.' },
        makeWidget().config,
      ),
    );
  });

  it('summarizes fractional legacy maxItems without rewriting it', () => {
    widgetState = stateFor(makeWidget({ config: { ...makeWidget().config, maxItems: 7.8 } }));
    renderPage('owner');
    expect(screen.getByRole('group', { name: 'Item count' })).toHaveTextContent('Include up to7');
    expect(screen.getByRole('link', { name: 'Change in Designer' })).toHaveAttribute(
      'href',
      '/widgets/w1/design',
    );
    expect(mutations.updateWidgetConfig).not.toHaveBeenCalled();
  });

  it('summarizes oversized legacy maxItems at the payload guardrail without rewriting it', () => {
    widgetState = stateFor(makeWidget({ config: { ...makeWidget().config, maxItems: 100 } }));
    renderPage('owner');
    expect(screen.getByRole('group', { name: 'Item count' })).toHaveTextContent('Include up to25');
    expect(mutations.updateWidgetConfig).not.toHaveBeenCalled();
  });

  it('summarizes legacy and invalid missing counts with the runtime default without rewriting them', () => {
    const legacyConfig: Partial<Widget['config']> = { ...makeWidget().config };
    Reflect.deleteProperty(legacyConfig, 'maxItems');
    widgetState = stateFor(makeWidget({ config: legacyConfig as Widget['config'] }));
    renderPage('owner');
    const summary = screen.getByRole('group', { name: 'Item count' });
    expect(summary).toHaveTextContent('Include up to15');
    expect(summary).toHaveTextContent('Visible at onceAll included');
    expect(within(summary).queryByRole('combobox')).not.toBeInTheDocument();
    expect(mutations.updateWidgetConfig).not.toHaveBeenCalled();
  });
});

describe('WidgetSettingsPage — Install section', () => {
  it('shows the factual verification state and embed snippet', () => {
    renderPage('owner');
    expect(screen.getByText(/not served this active widget/i)).toBeInTheDocument();
    expect(screen.getByText(/data-announceit="w1"/)).toBeInTheDocument();
  });

  it('links the developer handoff as a mailto and guided setup as a route', () => {
    renderPage('owner');
    const mailto = screen.getByRole('link', { name: 'Email instructions to a developer' });
    expect(mailto).toHaveAttribute('href', expect.stringContaining('mailto:'));
    expect(mailto.getAttribute('href')).toContain(encodeURIComponent('data-announceit'));
    expect(screen.getByRole('link', { name: 'Restart guided setup' })).toHaveAttribute(
      'href',
      '/widgets/w1/setup',
    );
  });

  it('links restart guided setup with ?restart=1 for an already verified widget', () => {
    widgetState = stateFor(makeWidget({ firstServedAt: '2026-03-01T14:47:00Z' }));
    renderPage('owner');
    expect(screen.getByRole('link', { name: 'Restart guided setup' })).toHaveAttribute(
      'href',
      '/widgets/w1/setup?restart=1',
    );
  });

  it('hides restart guided setup from roles guided setup would bounce', () => {
    const viewerView = renderPage('viewer');
    expect(screen.queryByRole('link', { name: 'Restart guided setup' })).not.toBeInTheDocument();
    viewerView.unmount();

    renderPage('editor');
    expect(screen.getByRole('link', { name: 'Restart guided setup' })).toHaveAttribute(
      'href',
      '/widgets/w1/setup',
    );
  });
});

describe('WidgetSettingsPage — Lifecycle & danger', () => {
  it('unpublishes an active widget through the lifecycle path', async () => {
    renderPage('owner');
    fireEvent.click(screen.getByRole('button', { name: 'Unpublish' }));
    await waitFor(() =>
      expect(mutations.changeWidgetLifecycle).toHaveBeenCalledWith('w1', 'draft'),
    );
  });

  it('offers publish for a draft and restore for an archived widget', () => {
    widgetState = stateFor(makeWidget({ status: 'draft' }));
    const { unmount } = renderPage('owner');
    expect(screen.getByRole('button', { name: 'Publish' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Unpublish' })).not.toBeInTheDocument();
    unmount();

    widgetState = stateFor(makeWidget({ status: 'archived' }));
    renderPage('owner');
    expect(screen.getByRole('button', { name: 'Restore to active' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument();
  });

  it('requires dialog confirmation before deleting, with accurate soft-delete copy', async () => {
    renderPage('owner');
    fireEvent.click(screen.getByRole('button', { name: 'Delete widget…' }));
    expect(mutations.deleteWidget).not.toHaveBeenCalled();
    // The copy must state the soft-delete contract exactly: embeds stop
    // rendering, history is preserved, restoration requires support.
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent(/stop rendering this widget/i);
    expect(dialog).toHaveTextContent(/history (is|are) preserved/i);
    expect(dialog).toHaveTextContent(/support/i);
    expect(dialog).not.toHaveTextContent(/permanently removes/i);
    fireEvent.click(screen.getByRole('button', { name: 'Delete widget' }));
    await waitFor(() => expect(mutations.deleteWidget).toHaveBeenCalledWith('w1'));
  });

  it('transfers ownership only to an active member through the confirmed dialog', async () => {
    renderPage('owner');
    fireEvent.click(screen.getByRole('button', { name: 'Transfer ownership…' }));
    const dialog = await screen.findByRole('alertdialog');
    // Copy contract: former owner becomes an editor-equivalent; billing responsibility moves.
    expect(dialog).toHaveTextContent(/Can edit widget/);
    expect(dialog).toHaveTextContent(/Future usage billing for this widget moves/i);

    // Wait for members to load; pending invitations are not eligible targets.
    const select = await screen.findByLabelText('New owner');
    await waitFor(() => expect(sharing.fetchCollaborators).toHaveBeenCalledWith('w1'));
    const options = Array.from((select as HTMLSelectElement).options).map((o) => o.value);
    expect(options).toContain('u-editor');
    expect(options).not.toContain('u-pending');

    // Confirm stays disabled until an explicit target is chosen.
    const confirm = screen.getByRole('button', { name: 'Transfer ownership' });
    expect(confirm).toBeDisabled();
    fireEvent.change(select, { target: { value: 'u-editor' } });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    await waitFor(() => expect(sharing.transferOwnership).toHaveBeenCalledWith('w1', 'u-editor'));
    await waitFor(() => expect(screen.getByText(/Ownership transferred/i)).toBeInTheDocument());
  });
});
