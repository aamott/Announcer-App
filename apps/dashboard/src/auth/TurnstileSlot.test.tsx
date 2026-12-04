import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { TurnstileSlot, TURNSTILE_BYPASS_TOKEN } from './TurnstileSlot.js';

describe('TurnstileSlot (bypass path)', () => {
  afterEach(() => {
    delete (window as { turnstile?: unknown }).turnstile;
  });

  it('emits the bypass token and shows a dev note when no site key is set', () => {
    const onToken = vi.fn();
    // No siteKey prop and (in test) VITE_TURNSTILE_SITE_KEY is unset → bypass.
    render(<TurnstileSlot action="signup" onToken={onToken} siteKey="" />);

    expect(onToken).toHaveBeenCalledTimes(1);
    expect(onToken).toHaveBeenCalledWith(TURNSTILE_BYPASS_TOKEN);

    // Accessible: labelled group + polite status note.
    expect(screen.getByRole('group', { name: 'Security challenge' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/skipped in development/i);
  });

  it('does not render the real widget container in bypass mode', () => {
    render(<TurnstileSlot action="signin" onToken={vi.fn()} siteKey="" />);
    expect(screen.queryByTestId('turnstile-widget')).not.toBeInTheDocument();
  });
});

describe('TurnstileSlot (real challenge path)', () => {
  afterEach(() => {
    delete (window as { turnstile?: unknown }).turnstile;
    vi.restoreAllMocks();
  });

  it('renders the widget and forwards the solved token via onToken', async () => {
    const onToken = vi.fn();
    const renderSpy = vi.fn(
      (_el: HTMLElement, opts: { callback?: (t: string) => void; action?: string }) => {
        // Simulate Cloudflare solving the challenge.
        opts.callback?.('solved-token');
        return 'widget-1';
      },
    );
    (window as unknown as { turnstile: unknown }).turnstile = {
      render: renderSpy,
      remove: vi.fn(),
      reset: vi.fn(),
    };

    render(<TurnstileSlot action="password_reset" onToken={onToken} siteKey="0xSITEKEY" />);

    // The widget container is rendered (no dev note).
    expect(screen.getByTestId('turnstile-widget')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    await waitFor(() => expect(onToken).toHaveBeenCalledWith('solved-token'));
    // The configured action is passed to Cloudflare.
    expect(renderSpy.mock.calls[0]?.[1].action).toBe('password_reset');
  });

  it('invokes onError when the challenge errors', async () => {
    const onError = vi.fn();
    (window as unknown as { turnstile: unknown }).turnstile = {
      render: (_el: HTMLElement, opts: { 'error-callback'?: () => void }) => {
        opts['error-callback']?.();
        return 'widget-2';
      },
      remove: vi.fn(),
      reset: vi.fn(),
    };

    render(
      <TurnstileSlot action="signin" onToken={vi.fn()} onError={onError} siteKey="0xSITEKEY" />,
    );
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
  });
});
