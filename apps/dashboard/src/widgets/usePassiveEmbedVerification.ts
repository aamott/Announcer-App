/**
 * Passive browser-embed verification checks for guided setup.
 *
 * Checks happen on tab visibility/focus return and on a light interval, but
 * only while the setup surface is visible and the widget remains unverified.
 * Once `active` flips false (verification or leaving setup), every listener's
 * check becomes a no-op and the interval is permanently cleared.
 */
import { useCallback, useEffect, useState } from 'react';

export const EMBED_VERIFICATION_POLL_INTERVAL_MS = 15_000;

export interface UsePassiveEmbedVerificationOptions {
  /** True only while the visible setup flow is waiting for `firstServedAt`. */
  readonly active: boolean;
  /** Starts a silent data refresh. Completion is represented by `firstServedAt` changing upstream. */
  readonly onCheck: () => void;
  readonly pollIntervalMs?: number;
}

export interface PassiveEmbedVerification {
  readonly isVisible: boolean;
  readonly lastCheckedAt: number | null;
  readonly checkNow: () => void;
}

function documentIsVisible(): boolean {
  return document.visibilityState !== 'hidden';
}

export function usePassiveEmbedVerification({
  active,
  onCheck,
  pollIntervalMs = EMBED_VERIFICATION_POLL_INTERVAL_MS,
}: UsePassiveEmbedVerificationOptions): PassiveEmbedVerification {
  const [isVisible, setIsVisible] = useState(documentIsVisible);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);

  const checkNow = useCallback(() => {
    if (!active) return;
    setLastCheckedAt(Date.now());
    onCheck();
  }, [active, onCheck]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      const visible = documentIsVisible();
      setIsVisible(visible);
      // Returning to the tab is the highest-signal moment: the customer has
      // usually just visited their site in another tab, so check immediately.
      if (visible) checkNow();
    };
    const handleFocus = () => {
      const visible = documentIsVisible();
      setIsVisible(visible);
      if (visible) checkNow();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, [checkNow]);

  useEffect(() => {
    if (!active || !isVisible) return;
    const interval = window.setInterval(checkNow, pollIntervalMs);
    return () => window.clearInterval(interval);
  }, [active, checkNow, isVisible, pollIntervalMs]);

  return { isVisible, lastCheckedAt, checkNow };
}
