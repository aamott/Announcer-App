import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TURNSTILE_BYPASS_TOKEN } from '../../auth/TurnstileSlot.js';

const requestPasswordReset = vi.fn();

vi.mock('../../auth/authApi.js', () => ({
  requestPasswordReset: (...args: unknown[]) => requestPasswordReset(...args),
}));

const { ResetPasswordRequestPage } = await import('./ResetPasswordRequestPage.js');

function renderResetRequest() {
  return render(
    <MemoryRouter>
      <ResetPasswordRequestPage />
    </MemoryRouter>,
  );
}

afterEach(() => vi.clearAllMocks());

describe('ResetPasswordRequestPage', () => {
  it('validates email locally before a server round trip', () => {
    renderResetRequest();
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(screen.getByText('Enter your email address.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(requestPasswordReset).not.toHaveBeenCalled();
  });

  it('uses email keyboard attributes and sends the captcha token', async () => {
    requestPasswordReset.mockResolvedValue(undefined);
    renderResetRequest();
    const emailInput = screen.getByLabelText('Email');
    expect(emailInput).toHaveAttribute('autocapitalize', 'none');
    expect(emailInput).toHaveAttribute('spellcheck', 'false');
    expect(emailInput).toHaveAttribute('enterkeyhint', 'go');

    fireEvent.change(emailInput, { target: { value: 'owner@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));

    await waitFor(() => expect(requestPasswordReset).toHaveBeenCalledTimes(1));
    expect(requestPasswordReset).toHaveBeenCalledWith('owner@example.com', TURNSTILE_BYPASS_TOKEN);
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'If an account exists for owner@example.com, a password reset link is on its way.',
      ),
    );
  });

  it('keeps server errors human and focus-managed without revealing raw details', async () => {
    requestPasswordReset.mockRejectedValue(new Error('smtplib account enumeration detail'));
    renderResetRequest();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'owner@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('We could not send the reset email right now.');
    expect(alert).not.toHaveTextContent('enumeration detail');
    await waitFor(() => expect(alert).toHaveFocus());
    expect(screen.getByLabelText('Email')).toHaveValue('owner@example.com');
  });
});
