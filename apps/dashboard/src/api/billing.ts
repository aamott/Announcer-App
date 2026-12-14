/** Billing API calls + a React hook for loading and mutating billing status. */
import { useCallback, useEffect, useState } from 'react';
import type {
  BillingStatus,
  ChangeSubscriptionRequest,
  Tier,
  UpdatePaygRequest,
} from '@announceit/types';
import { api } from './client.js';

function fetchBillingStatus(): Promise<BillingStatus> {
  return api.get<BillingStatus>('/billing/status');
}

export function updatePayg(body: UpdatePaygRequest): Promise<BillingStatus> {
  return api.post<BillingStatus>('/billing/payg', body);
}

export function changeSubscription(tier: Tier): Promise<BillingStatus> {
  const body: ChangeSubscriptionRequest = { tier };
  return api.post<BillingStatus>('/billing/subscription', body);
}

export function createCheckoutSession(tier: Exclude<Tier, 'free'>): Promise<{ url: string }> {
  return api.post<{ url: string }>('/billing/checkout', { tier });
}

export function createBillingPortalSession(): Promise<{ url: string }> {
  return api.post<{ url: string }>('/billing/portal', {});
}

export interface BillingState {
  readonly status: BillingStatus | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly reload: () => void;
  readonly apply: (next: BillingStatus) => void;
}

/**
 * Loads billing status on mount and exposes reload/apply helpers.
 *
 * @param enabled - Pass false to skip the fetch entirely (the widget page only
 *   loads billing for owners: the spending cap that restricts a widget is the
 *   OWNER's, and a collaborator's own billing says nothing about the widget
 *   they are viewing). State stays null and consumers fail open.
 */
export function useBillingStatus(enabled = true): BillingState {
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    fetchBillingStatus()
      .then(setStatus)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Failed to load billing'))
      .finally(() => setLoading(false));
  }, [enabled]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { status: enabled ? status : null, loading, error, reload, apply: setStatus };
}
