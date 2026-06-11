/** Billing API calls + a React hook for loading and mutating billing status. */
import { useCallback, useEffect, useState } from 'react';
import type {
  BillingStatus,
  ChangeSubscriptionRequest,
  Tier,
  UpdatePaygRequest,
} from '@announceit/types';
import { api } from './client.js';

export function fetchBillingStatus(): Promise<BillingStatus> {
  return api.get<BillingStatus>('/billing/status');
}

export function updatePayg(body: UpdatePaygRequest): Promise<BillingStatus> {
  return api.post<BillingStatus>('/billing/payg', body);
}

export function changeSubscription(tier: Tier): Promise<BillingStatus> {
  const body: ChangeSubscriptionRequest = { tier };
  return api.post<BillingStatus>('/billing/subscription', body);
}

export interface BillingState {
  readonly status: BillingStatus | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly reload: () => void;
  readonly apply: (next: BillingStatus) => void;
}

/** Loads billing status on mount and exposes reload/apply helpers. */
export function useBillingStatus(): BillingState {
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    fetchBillingStatus()
      .then(setStatus)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Failed to load billing'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { status, loading, error, reload, apply: setStatus };
}
