import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LoginForm } from './LoginForm.js';

const mocks = vi.hoisted(() => ({ signIn: vi.fn() }));

vi.mock('./supabaseClient.js', () => ({ signIn: mocks.signIn }));

function fillAndSubmit(email = 'operator@example.com', password = 'correct horse') {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
}

describe('LoginForm', () => {
  beforeEach(() => {
    mocks.signIn.mockReset();
    mocks.signIn.mockResolvedValue({ session: null, error: null });
  });

  it('submits the entered credentials', async () => {
    render(<LoginForm />);
    fillAndSubmit();

    await waitFor(() => {
      expect(mocks.signIn).toHaveBeenCalledWith('operator@example.com', 'correct horse');
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('disables the form while sign-in is in flight, then re-enables it', async () => {
    let resolveSignIn: ((value: { session: null; error: null }) => void) | undefined;
    mocks.signIn.mockReturnValue(
      new Promise((resolve) => {
        resolveSignIn = resolve;
      }),
    );
    render(<LoginForm />);
    fillAndSubmit();

    expect(screen.getByLabelText('Email')).toBeDisabled();
    expect(screen.getByLabelText('Password')).toBeDisabled();
    expect(screen.getByRole('button', { name: /signing in/i })).toBeDisabled();

    resolveSignIn?.({ session: null, error: null });
    await waitFor(() => expect(screen.getByLabelText('Email')).toBeEnabled());
  });

  it('shows the sign-in error without clearing the entered email', async () => {
    mocks.signIn.mockResolvedValue({ session: null, error: 'Invalid login credentials' });
    render(<LoginForm />);
    fillAndSubmit();

    expect(await screen.findByText('Invalid login credentials')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveValue('operator@example.com');
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeEnabled();
  });
});
