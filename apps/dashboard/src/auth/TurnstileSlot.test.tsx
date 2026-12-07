import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  isTurnstileSubmissionBlocked,
  resolveTurnstileMode,
  TurnstileSlot,
  TURNSTILE_BYPASS_TOKEN,
} from './TurnstileSlot.js';

function removeTurnstileScripts() {
  document.head
    .querySelectorAll('script[src^="https://challenges.cloudflare.com/turnstile/"]')
    .forEach((script) => script.remove());
}

afterEach(() => {
  delete (window as { turnstile?: unknown }).turnstile;
  removeTurnstileScripts();
  vi.restoreAllMocks();
});

describe('TurnstileSlot (explicit development bypass)', () => {
  it('emits the bypass token and clearly labels itself non-production', () => {
    const onToken = vi.fn();
    render(<TurnstileSlot action="signup" onToken={onToken} siteKey="" />);

    expect(onToken).toHaveBeenCalledWith(TURNSTILE_BYPASS_TOKEN);
    expect(screen.getByRole('group', { name: 'Security challenge' })).toHaveAttribute(
      'data-turnstile-state',
      'bypass',
    );
    expect(screen.getByRole('status')).toHaveTextContent(/development-only security bypass/i);
    expect(screen.getByRole('status')).toHaveTextContent(/never use this bypass in production/i);
    expect(screen.queryByTestId('turnstile-widget')).not.toBeInTheDocument();
  });

  it('resolves a missing production key as unconfigured rather than bypass', () => {
    expect(resolveTurnstileMode('', false)).toBe('unconfigured');
    expect(resolveTurnstileMode('', true)).toBe('bypass');
    expect(resolveTurnstileMode('site-key', false)).toBe('challenge');
  });

  it('blocks silent submission while a required token is pending, except after a visible error', () => {
    expect(isTurnstileSubmissionBlocked('loading', undefined)).toBe(true);
    expect(isTurnstileSubmissionBlocked('ready', undefined)).toBe(true);
    expect(isTurnstileSubmissionBlocked('unconfigured', undefined)).toBe(true);
    expect(isTurnstileSubmissionBlocked('error', undefined)).toBe(false);
    expect(isTurnstileSubmissionBlocked('bypass', undefined)).toBe(false);
    expect(isTurnstileSubmissionBlocked('ready', 'token')).toBe(false);
  });
});

describe('TurnstileSlot (real challenge path)', () => {
  it('shows a reserved loading state before the challenge API is available', () => {
    render(<TurnstileSlot action="signin" onToken={vi.fn()} siteKey="0xSITEKEY" />);

    expect(screen.getByRole('group', { name: 'Security challenge' })).toHaveAttribute(
      'data-turnstile-state',
      'loading',
    );
    expect(screen.getByText('Loading security check…')).toBeInTheDocument();
  });

  it('renders the widget and exposes a visible solved state with the token', async () => {
    const onToken = vi.fn();
    const turnstileRender = vi.fn(
      (_el: HTMLElement, opts: { callback?: (t: string) => void; action?: string }) => {
        opts.callback?.('solved-token');
        return 'widget-1';
      },
    );
    (window as unknown as { turnstile: unknown }).turnstile = {
      render: turnstileRender,
      remove: vi.fn(),
      reset: vi.fn(),
    };

    render(<TurnstileSlot action="password_reset" onToken={onToken} siteKey="0xSITEKEY" />);
    await act(async () => {});

    expect(onToken).toHaveBeenCalledWith('solved-token');
    expect(turnstileRender.mock.calls[0]?.[1].action).toBe('password_reset');
    expect(screen.getByRole('group', { name: 'Security challenge' })).toHaveAttribute(
      'data-turnstile-state',
      'solved',
    );
    expect(screen.getByText('Security check complete.')).toBeInTheDocument();
    expect(screen.queryByText('Loading security check…')).not.toBeInTheDocument();
  });

  it('keeps an unsolved rendered challenge programmatically distinct as ready', async () => {
    (window as unknown as { turnstile: unknown }).turnstile = {
      render: vi.fn(() => 'widget-ready'),
      remove: vi.fn(),
      reset: vi.fn(),
    };

    render(<TurnstileSlot action="signin" onToken={vi.fn()} siteKey="0xSITEKEY" />);
    await act(async () => {});

    expect(screen.getByRole('group', { name: 'Security challenge' })).toHaveAttribute(
      'data-turnstile-state',
      'ready',
    );
    expect(screen.getByTestId('turnstile-widget')).toBeInTheDocument();
  });

  it('shows challenge errors and retries until a token is solved', async () => {
    const onToken = vi.fn();
    const onError = vi.fn();
    let renders = 0;
    (window as unknown as { turnstile: unknown }).turnstile = {
      render: (
        _el: HTMLElement,
        opts: { callback?: (t: string) => void; 'error-callback'?: () => void },
      ) => {
        renders += 1;
        if (renders === 1) opts['error-callback']?.();
        else opts.callback?.('retry-token');
        return `widget-${renders}`;
      },
      remove: vi.fn(),
      reset: vi.fn(),
    };

    render(
      <TurnstileSlot action="signin" onToken={onToken} onError={onError} siteKey="0xSITEKEY" />,
    );
    await act(async () => {});

    expect(onError).toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/security check did not load/i);
    expect(screen.getByRole('group', { name: 'Security challenge' })).toHaveAttribute(
      'data-turnstile-state',
      'error',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Retry security check' }));
    await act(async () => {});

    expect(onToken).toHaveBeenCalledWith('retry-token');
    expect(screen.getByRole('group', { name: 'Security challenge' })).toHaveAttribute(
      'data-turnstile-state',
      'solved',
    );
  });
});
