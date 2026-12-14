import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const signUpWithPassword = vi.fn();
const signInWithGoogle = vi.fn();

vi.mock('../../auth/authApi.js', () => ({
  signUpWithPassword: (...args: unknown[]) => signUpWithPassword(...args),
  signInWithGoogle: (...args: unknown[]) => signInWithGoogle(...args),
}));

const { SignUpPage } = await import('./SignUpPage.js');

function renderSignUp() {
  return render(
    <MemoryRouter initialEntries={['/signup']}>
      <Routes>
        <Route path="/signup" element={<SignUpPage />} />
        <Route path="/verify-email" element={<div>VERIFY SCREEN</div>} />
        <Route path="/overview" element={<div>OVERVIEW SHELL</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => vi.clearAllMocks());

function fillValid() {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@user.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'sup3rsecret' } });
  fireEvent.change(screen.getByLabelText('Confirm password'), {
    target: { value: 'sup3rsecret' },
  });
}

describe('SignUpPage', () => {
  it('shows the signup-only product promise under the wordmark', () => {
    renderSignUp();
    expect(
      screen.getByText('Update your website from your phone — without touching your website.'),
    ).toBeInTheDocument();
  });

  it('rejects mismatched passwords inline before calling the API', () => {
    renderSignUp();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@user.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'sup3rsecret' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'different' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Confirm password')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Confirm password')).toHaveAttribute(
      'aria-describedby',
      'confirm-error',
    );
    expect(screen.getByLabelText('Confirm password')).toHaveFocus();
    expect(signUpWithPassword).not.toHaveBeenCalled();
  });

  it('rejects short passwords inline', () => {
    renderSignUp();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@user.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'short' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveFocus();
    expect(signUpWithPassword).not.toHaveBeenCalled();
  });

  it('fails empty required fields locally before a server round trip', () => {
    renderSignUp();
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByText('Enter your email address.')).toBeInTheDocument();
    expect(screen.getByText('Choose a password.')).toBeInTheDocument();
    expect(screen.getByText('Confirm your password.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(signUpWithPassword).not.toHaveBeenCalled();
  });

  it('uses the expected mobile keyboard completion order', () => {
    renderSignUp();
    expect(screen.getByLabelText(/Name/)).toHaveAttribute('enterkeyhint', 'next');
    expect(screen.getByLabelText('Email')).toHaveAttribute('enterkeyhint', 'next');
    expect(screen.getByLabelText('Email')).toHaveAttribute('autocapitalize', 'none');
    expect(screen.getByLabelText('Email')).toHaveAttribute('spellcheck', 'false');
    expect(screen.getByLabelText('Password')).toHaveAttribute('enterkeyhint', 'next');
    expect(screen.getByLabelText('Confirm password')).toHaveAttribute('enterkeyhint', 'go');
    expect(screen.getByLabelText('Password')).toHaveAttribute('autocomplete', 'new-password');
  });

  it.each([
    { needsVerification: true, destination: 'VERIFY SCREEN' },
    { needsVerification: false, destination: 'OVERVIEW SHELL' },
  ])('routes successful signup to $destination', async ({ needsVerification, destination }) => {
    signUpWithPassword.mockResolvedValue({ needsVerification });
    renderSignUp();
    fillValid();
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(signUpWithPassword).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(destination)).toBeInTheDocument();
  });

  it('maps server failures to focused safe copy and preserves values', async () => {
    signUpWithPassword.mockRejectedValue(
      Object.assign(new Error('User already registered'), { code: 'user_already_exists' }),
    );
    renderSignUp();
    fillValid();
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('We could not create an account with that email.');
    expect(alert).not.toHaveTextContent('User already registered');
    expect(within(alert).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/signin');
    await waitFor(() => expect(alert).toHaveFocus());
    expect(screen.getByLabelText('Email')).toHaveValue('new@user.com');
    expect(screen.getByLabelText('Password')).toHaveValue('sup3rsecret');
  });
});
