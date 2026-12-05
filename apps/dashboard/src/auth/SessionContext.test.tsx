import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { SessionProvider, useSession } from './SessionContext.js';

/** Probe that surfaces session state for assertions. */
function Probe() {
  const { status, isAuthenticated } = useSession();
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="authed">{String(isAuthenticated)}</span>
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
});
