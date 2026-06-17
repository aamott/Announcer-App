import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  it('rejects mismatched passwords before calling the API', async () => {
    renderSignUp();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@user.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'sup3rsecret' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'different' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    // The error banner (role=alert) is distinct from the inline field hint.
    expect(await screen.findByRole('alert')).toHaveTextContent('Passwords do not match.');
    expect(signUpWithPassword).not.toHaveBeenCalled();
  });

  it('rejects short passwords', async () => {
    renderSignUp();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@user.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'short' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/at least 8 characters/i);
    expect(signUpWithPassword).not.toHaveBeenCalled();
  });

  it('routes to verify-email when verification is required', async () => {
    signUpWithPassword.mockResolvedValue({ needsVerification: true });
    renderSignUp();
    fillValid();
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(signUpWithPassword).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('VERIFY SCREEN')).toBeInTheDocument();
  });
});
