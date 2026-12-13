import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  EMBED_VERIFICATION_POLL_INTERVAL_MS,
  usePassiveEmbedVerification,
} from './usePassiveEmbedVerification.js';

function setVisibility(value: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => value,
  });
}

describe('usePassiveEmbedVerification', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setVisibility('visible');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    setVisibility('visible');
  });

  it('polls lightly only while visible and unverified', () => {
    const onCheck = vi.fn();
    const { result, rerender } = renderHook(
      ({ active }) => usePassiveEmbedVerification({ active, onCheck }),
      { initialProps: { active: true } },
    );

    expect(result.current.isVisible).toBe(true);
    expect(onCheck).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(EMBED_VERIFICATION_POLL_INTERVAL_MS);
    });
    expect(onCheck).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(EMBED_VERIFICATION_POLL_INTERVAL_MS);
    });
    expect(onCheck).toHaveBeenCalledTimes(2);

    // Verification flips active false upstream; the interval is permanently stopped.
    rerender({ active: false });
    act(() => {
      vi.advanceTimersByTime(EMBED_VERIFICATION_POLL_INTERVAL_MS * 4);
    });
    expect(onCheck).toHaveBeenCalledTimes(2);
  });

  it('does not start polling while the document is hidden', () => {
    setVisibility('hidden');
    const onCheck = vi.fn();
    renderHook(() => usePassiveEmbedVerification({ active: true, onCheck }));

    act(() => {
      vi.advanceTimersByTime(EMBED_VERIFICATION_POLL_INTERVAL_MS * 3);
    });
    expect(onCheck).not.toHaveBeenCalled();
  });

  it('returning visibility triggers an immediate check and resumes the interval', () => {
    setVisibility('hidden');
    const onCheck = vi.fn();
    renderHook(() => usePassiveEmbedVerification({ active: true, onCheck }));

    act(() => {
      setVisibility('visible');
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(onCheck).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(EMBED_VERIFICATION_POLL_INTERVAL_MS);
    });
    expect(onCheck).toHaveBeenCalledTimes(2);
  });

  it('window focus triggers an immediate check only while visible', () => {
    const onCheck = vi.fn();
    renderHook(() => usePassiveEmbedVerification({ active: true, onCheck }));

    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(onCheck).toHaveBeenCalledTimes(1);

    act(() => {
      setVisibility('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
    });
    act(() => {
      window.dispatchEvent(new Event('focus'));
      vi.advanceTimersByTime(EMBED_VERIFICATION_POLL_INTERVAL_MS * 2);
    });
    expect(onCheck).toHaveBeenCalledTimes(1);
  });

  it('shares an in-flight check across visibility, focus, polling, and manual checks', async () => {
    let finish: (() => void) | undefined;
    const onCheck = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const { result } = renderHook(() => usePassiveEmbedVerification({ active: true, onCheck }));

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
      vi.advanceTimersByTime(EMBED_VERIFICATION_POLL_INTERVAL_MS);
      result.current.checkNow();
    });
    expect(onCheck).toHaveBeenCalledOnce();

    await act(async () => finish?.());
    act(() => result.current.checkNow());
    expect(onCheck).toHaveBeenCalledTimes(2);
    await act(async () => finish?.());
  });

  it('manual check is exposed but becomes a no-op after verification', () => {
    const onCheck = vi.fn();
    const { result, rerender } = renderHook(
      ({ active }) => usePassiveEmbedVerification({ active, onCheck }),
      { initialProps: { active: true } },
    );

    act(() => result.current.checkNow());
    expect(onCheck).toHaveBeenCalledTimes(1);

    rerender({ active: false });
    act(() => result.current.checkNow());
    expect(onCheck).toHaveBeenCalledTimes(1);
  });
});
