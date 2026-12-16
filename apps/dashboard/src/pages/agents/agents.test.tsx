import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Widget } from '@announceit/types';
import { AgentConsentPage } from './AgentConsentPage.js';
import { AgentConnectionsPage } from './AgentConnectionsPage.js';
import {
  rememberAgentConsent,
  signInDestination,
  takeAgentConsent,
} from '../../auth/signInReturn.js';
import { RedirectAuthed } from '../../auth/RequireAuth.js';
import { api } from '../../api/client.js';
import { writeTextToClipboard } from '../../widgets/clipboard.js';

vi.mock('../../api/client.js', () => ({ api: { get: vi.fn(), post: vi.fn(), del: vi.fn() } }));
vi.mock('../../widgets/clipboard.js', () => ({ writeTextToClipboard: vi.fn() }));

const { owner, other, signOut } = vi.hoisted(() => ({
  owner: '51603c7b-5c14-465d-bab4-235835b4cf47',
  other: '5cf6855e-d246-4e8b-8a7c-4738267d9ac2',
  signOut: vi.fn(),
}));
vi.mock('../../auth/SessionContext.js', () => ({
  useSession: () => ({ user: { id: owner }, status: 'authenticated', signOut }),
}));
let choices: Widget[] = [];
vi.mock('../../widgets/useWidgets.js', () => ({
  useWidgets: () => ({ widgets: choices, loading: false, error: null }),
}));
const intent = 'b603a0db-7247-4402-9ecd-e34ed2fcc891';
const link = '/agent/authorize?intent=' + intent;

function renderAt(element: React.ReactNode, url = link) {
  return render(<MemoryRouter initialEntries={[url]}>{element}</MemoryRouter>);
}

function review() {
  vi.mocked(api.get).mockResolvedValue({
    accountId: owner,
    accountEmail: 'site-owner@example.test',
    clientName: 'Codex',
    callbackHost: 'localhost:43123',
  });
}

beforeEach(() => {
  choices = [
    { id: 'blog', name: 'Changelog', ownerId: owner, type: 'blog', status: 'active' },
    { id: 'callout', name: 'Notice', ownerId: owner, type: 'callout', status: 'draft' },
    { id: 'shared', name: 'Shared widget', ownerId: other, type: 'blog', status: 'active' },
    { id: 'archive', name: 'Archived widget', ownerId: owner, type: 'blog', status: 'archived' },
  ] as Widget[];
  signOut.mockResolvedValue(undefined);
});
afterEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
});

it('requires explicit widget consent and offers draft access only for feeds', async () => {
  review();
  vi.mocked(api.post).mockResolvedValue({ redirectTo: 'https://unexpected.example/callback' });
  renderAt(<AgentConsentPage />);
  expect(await screen.findByText('Codex')).toBeVisible();
  expect(screen.getByText(/site-owner@example.test/)).toBeVisible();
  expect(screen.queryByText('Shared widget')).not.toBeInTheDocument();
  expect(screen.queryByText('Archived widget')).not.toBeInTheDocument();
  const approve = screen.getByRole('button', { name: 'Approve connection' });
  expect(approve).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: /Notice/ }));
  expect(screen.getByRole('radio', { name: 'Read content and save drafts' })).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: /Changelog/ }));
  fireEvent.click(screen.getByRole('radio', { name: 'Read content and save drafts' }));
  fireEvent.click(approve);
  await waitFor(() =>
    expect(api.post).toHaveBeenCalledWith('/agent/consents/' + intent, {
      accountId: owner,
      decision: 'approve',
      widgetIds: ['callout', 'blog'],
      canDraft: true,
    }),
  );
  expect(
    await screen.findByText('Start a new connection from your local MCP client.'),
  ).toBeVisible();
});

it('lets the user switch accounts or deny the request without selecting widgets', async () => {
  review();
  vi.mocked(api.post).mockRejectedValue(new Error('Request expired.'));
  renderAt(<AgentConsentPage />);
  await screen.findByRole('button', { name: 'Deny' });
  fireEvent.click(screen.getByRole('button', { name: 'Use another account' }));
  expect(signOut).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button', { name: 'Deny' }));
  expect(api.post).toHaveBeenCalledWith('/agent/consents/' + intent, {
    accountId: owner,
    decision: 'deny',
  });
  expect(await screen.findByText('Request expired.')).toBeVisible();
});

it('offers recovery for missing or expired authorization requests', async () => {
  const view = renderAt(<AgentConsentPage />, '/agent/authorize');
  expect(screen.getByText('Start the connection from your MCP client.')).toBeVisible();
  view.unmount();
  vi.mocked(api.get).mockRejectedValue(new Error('Request expired.'));
  renderAt(<AgentConsentPage />);
  expect(await screen.findByText('Request expired.')).toBeVisible();
});

it('copies client setup and revokes a named connection after confirmation', async () => {
  vi.mocked(api.get).mockResolvedValue({
    endpoint: 'https://mcp.example/mcp',
    connections: [
      {
        id: 'conn-1',
        name: 'Codex',
        canDraft: true,
        expiresAt: '2027-01-01T00:00:00Z',
        widgets: [{ id: 'blog', name: 'Changelog' }],
      },
    ],
  });
  vi.mocked(api.del).mockResolvedValue({ ok: true });
  vi.mocked(writeTextToClipboard).mockResolvedValue(undefined);
  renderAt(<AgentConnectionsPage />, '/account/agents');
  fireEvent.click(await screen.findByRole('button', { name: 'Copy Codex setup' }));
  expect(writeTextToClipboard).toHaveBeenCalledWith(
    'codex mcp add announceit --url https://mcp.example/mcp',
  );
  expect(await screen.findByText('Copied to clipboard.')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Copy starter prompt' }));
  expect(writeTextToClipboard).toHaveBeenLastCalledWith(expect.stringContaining('review link'));
  fireEvent.click(screen.getByRole('button', { name: 'Revoke Codex' }));
  const dialog = await screen.findByRole('alertdialog');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke access' }));
  expect(api.del).toHaveBeenCalledWith('/agent/connections/conn-1');
  expect(await screen.findByText('No agents are connected.')).toBeVisible();
});

it('resumes only the same-tab agent consent after Google sign-in', () => {
  rememberAgentConsent(link);
  expect(takeAgentConsent()).toBe(link);
  expect(takeAgentConsent()).toBeUndefined();
  rememberAgentConsent('https://unrelated.example/agent/authorize?intent=' + intent);
  expect(takeAgentConsent()).toBeUndefined();
});

it('resumes consent when the auth guard sees sign-in complete before the form handler returns', async () => {
  function Destination() {
    const { search } = useLocation();
    return <p>Resumed {search}</p>;
  }
  render(
    <MemoryRouter initialEntries={[{ pathname: '/signin', state: { from: link } }]}>
      <Routes>
        <Route path="/signin" element={<RedirectAuthed>Sign in form</RedirectAuthed>} />
        <Route path="/agent/authorize" element={<Destination />} />
      </Routes>
    </MemoryRouter>,
  );
  expect(await screen.findByText('Resumed ?intent=' + intent)).toBeVisible();
  expect(signInDestination({ from: '//unrelated.example' })).toBe('/overview');
  expect(signInDestination({ from: 'https://unrelated.example' })).toBe('/overview');
});
