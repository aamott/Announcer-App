import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const signInWithPassword = vi.fn();
const signInWithGoogle = vi.fn();

vi.mock('../../auth/authApi.js', () => ({
  signInWithPassword: (...args: unknown[]) => signInWithPassword(...args),
  signInWithGoogle: (...args: unknown[]) => signInWithGoogle(...args),
}));

const { SignInPage } = await import('./SignInPage.js');

function renderSignIn() {
  return render(
    <MemoryRouter initialEntries={['/signin']}>
      <Routes>
        <Route path="/signin" element={<SignInPage />} />
        <Route path="/home" element={<div>HOME SHELL</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => vi.clearAllMocks());

describe('SignInPage', () => {
  it('submits credentials and navigates to the app on success', async () => {
    signInWithPassword.mockResolvedValue(undefined);
    renderSignIn();

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(signInWithPassword).toHaveBeenCalledTimes(1));
    expect(signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.com', password: 'secret123' });
    expect(await screen.findByText('HOME SHELL')).toBeInTheDocument();
  });

  it('shows an error message when sign-in fails', async () => {
    signInWithPassword.mockRejectedValue(new Error('Invalid login credentials'));
    renderSignIn();

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Invalid login credentials')).toBeInTheDocument();
  });

  it('starts the Google SSO flow', async () => {
    signInWithGoogle.mockResolvedValue(undefined);
    renderSignIn();
    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));
    await waitFor(() => expect(signInWithGoogle).toHaveBeenCalledTimes(1));
  });
});
