import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { User } from '@announceit/types';
import { StaticSessionProvider, type SessionContextValue } from '../../auth/SessionContext.js';
import { makeSession } from '../../test/session.js';

const resendVerification = vi.fn();

vi.mock('../../auth/authApi.js', () => ({
  resendVerification: (...args: unknown[]) => resendVerification(...args),
}));

const { VerifyEmailPage } = await import('./VerifyEmailPage.js');

const unverifiedUser: User = {
  id: 'user-1',
  email: 'new@user.com',
  displayName: 'New User',
  emailVerified: false,
  createdAt: '2026-01-01T00:00:00.000Z',
};

function renderVerify(sessionOverrides: Partial<SessionContextValue> = {}, emailState?: string) {
  const initialEntry = emailState
    ? { pathname: '/verify-email', state: { email: emailState } }
    : '/verify-email';
  return render(
    <StaticSessionProvider value={makeSession(sessionOverrides)}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/signup" element={<h1>Create an account</h1>} />
        </Routes>
      </MemoryRouter>
    </StaticSessionProvider>,
  );
}

function unverifiedSession(refresh: SessionContextValue['refresh']) {
  return {
    status: 'unverified' as const,
    user: unverifiedUser,
    isAuthenticated: false,
    emailVerified: false,
    refresh,
  };
}

afterEach(() => vi.clearAllMocks());

describe('VerifyEmailPage', () => {
  it('returns to signup after signing out', async () => {
    const signOut = vi.fn().mockResolvedValue(undefined);
    renderVerify({ ...unverifiedSession(vi.fn().mockResolvedValue('unverified')), signOut });
    fireEvent.click(screen.getByRole('button', { name: 'Sign out and start over' }));
    expect(await screen.findByRole('heading', { name: 'Create an account' })).toBeInTheDocument();
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('keeps verification usable when signing out to start over fails', async () => {
    const signOut = vi.fn().mockRejectedValueOnce(new Error('Request failed'));
    renderVerify({ ...unverifiedSession(vi.fn().mockResolvedValue('unverified')), signOut });
    fireEvent.click(screen.getByRole('button', { name: 'Sign out and start over' }));
    expect(await screen.findByText(/could not restart signup/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out and start over' })).toBeEnabled();
  });

  it('re-checks automatically when the window regains focus', async () => {
    const refresh = vi.fn().mockResolvedValue('unverified');
    renderVerify(unverifiedSession(refresh));

    expect(refresh).not.toHaveBeenCalled();
    fireEvent(window, new Event('focus'));

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('re-checks automatically when the document becomes visible', async () => {
    const refresh = vi.fn().mockResolvedValue('unverified');
    renderVerify(unverifiedSession(refresh));

    fireEvent(document, new Event('visibilitychange'));

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  it('keeps manual verification as a fallback with non-punishing feedback', async () => {
    const refresh = vi.fn().mockResolvedValue('unverified');
    renderVerify(unverifiedSession(refresh));

    fireEvent.click(screen.getByRole('button', { name: 'I’ve verified — continue' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('We can’t confirm it yet.');
    expect(alert).toHaveTextContent('open the email on this device and try again');
    await waitFor(() => expect(alert).toHaveFocus());
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('resends to the known email with enumeration-safe success copy', async () => {
    resendVerification.mockResolvedValue(undefined);
    const refresh = vi.fn().mockResolvedValue('unverified');
    renderVerify(unverifiedSession(refresh));

    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'resend the email' }));

    await waitFor(() => expect(resendVerification).toHaveBeenCalledWith('new@user.com'));
    expect(
      await screen.findByText(
        'If an account exists for new@user.com, a fresh verification link is on its way.',
      ),
    ).toBeInTheDocument();
  });

  it('shows and validates the email fallback input when no address is known', () => {
    const refresh = vi.fn().mockResolvedValue('unauthenticated');
    renderVerify({ status: 'unauthenticated', user: null, isAuthenticated: false, refresh });

    const emailInput = screen.getByLabelText('Email');
    expect(emailInput).toHaveAttribute('autocapitalize', 'none');
    expect(emailInput).toHaveAttribute('spellcheck', 'false');
    expect(emailInput).toHaveAttribute('enterkeyhint', 'go');

    fireEvent.click(screen.getByRole('button', { name: 'resend the email' }));
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument();
    expect(emailInput).toHaveAttribute('aria-invalid', 'true');
    expect(emailInput).toHaveFocus();
    expect(resendVerification).not.toHaveBeenCalled();
  });

  it('uses the signup-provided email when there is no session user', () => {
    const refresh = vi.fn().mockResolvedValue('unauthenticated');
    renderVerify(
      { status: 'unauthenticated', user: null, isAuthenticated: false, refresh },
      'state@user.com',
    );

    const emphasizedEmail = screen.getByText('state@user.com');
    expect(emphasizedEmail.parentElement).toHaveTextContent(
      'We sent a verification link to state@user.com. Click it, then come back here',
    );
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
  });
});
