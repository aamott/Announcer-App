import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const updatePassword = vi.fn();

vi.mock('../../auth/authApi.js', () => ({
  updatePassword: (...args: unknown[]) => updatePassword(...args),
}));

const { UpdatePasswordPage } = await import('./UpdatePasswordPage.js');

function renderUpdatePassword() {
  return render(
    <MemoryRouter>
      <UpdatePasswordPage />
    </MemoryRouter>,
  );
}

afterEach(() => vi.clearAllMocks());

describe('UpdatePasswordPage', () => {
  it('validates mismatched passwords inline before calling the API', () => {
    renderUpdatePassword();
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'sup3rsecret' } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'different' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Confirm new password')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Confirm new password')).toHaveFocus();
    expect(updatePassword).not.toHaveBeenCalled();
  });

  it('uses the correct new-password autocomplete and keyboard completion order', () => {
    renderUpdatePassword();
    expect(screen.getByLabelText('New password')).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByLabelText('New password')).toHaveAttribute('enterkeyhint', 'next');
    expect(screen.getByLabelText('Confirm new password')).toHaveAttribute('enterkeyhint', 'go');
  });

  it('shows a success state after updating the password', async () => {
    updatePassword.mockResolvedValue(undefined);
    renderUpdatePassword();
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'sup3rsecret' } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'sup3rsecret' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

    await waitFor(() => expect(updatePassword).toHaveBeenCalledWith('sup3rsecret'));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Your password has been updated. Redirecting you to the dashboard…',
    );
  });

  it('maps expired recovery sessions to a reset-link action instead of raw auth text', async () => {
    updatePassword.mockRejectedValue(
      Object.assign(new Error('Auth session missing'), { code: 'session_not_found' }),
    );
    renderUpdatePassword();
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'sup3rsecret' } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'sup3rsecret' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('That reset link has expired or already been used.');
    expect(alert).not.toHaveTextContent('Auth session missing');
    expect(within(alert).getByRole('link', { name: 'Request a new reset link' })).toHaveAttribute(
      'href',
      '/reset-password',
    );
    expect(screen.getByLabelText('New password')).toHaveValue('sup3rsecret');
  });
});
