import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SessionProvider, useSession } from './SessionContext.js';

/** Probe that surfaces session state for assertions. */
function Probe() {
  const { status, activeRole, isAuthenticated, setActiveRole } = useSession();
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="role">{activeRole}</span>
      <span data-testid="authed">{String(isAuthenticated)}</span>
      <button onClick={() => setActiveRole('viewer')}>make viewer</button>
    </div>
  );
}

describe('SessionProvider (no Supabase env)', () => {
  it('bootstraps to an unauthenticated, non-loading state', async () => {
    render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );
    // The bootstrap effect resolves the loading state to signed-out.
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated'));
    expect(screen.getByTestId('authed')).toHaveTextContent('false');
  });

  it('preserves the dev role-preview affordance', async () => {
    render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated'));
    expect(screen.getByTestId('role')).toHaveTextContent('owner');
    fireEvent.click(screen.getByRole('button', { name: 'make viewer' }));
    expect(screen.getByTestId('role')).toHaveTextContent('viewer');
  });
});
