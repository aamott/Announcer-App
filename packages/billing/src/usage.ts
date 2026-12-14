/** Shared, server-only access to committed widget usage for billing decisions. */
export async function sumOwnerWidgetViewsSince(
  supabaseUrl: string,
  serviceRoleKey: string,
  ownerId: string,
  since: string,
): Promise<number> {
  const url = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/sum_owner_widget_views_since`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_owner_id: ownerId, p_since: since }),
  });
  if (!response.ok) throw new Error(`Usage total lookup failed: ${response.status}`);
  const total: unknown = await response.json();
  if (typeof total !== 'number' || !Number.isSafeInteger(total)) {
    throw new Error('Usage total lookup returned an invalid count');
  }
  return total;
}

export interface PaygUsage {
  readonly views: number;
  readonly cents: number;
  readonly cycleId: string | null;
  readonly acceptingViews: boolean;
}

async function getPaygUsage(
  supabaseUrl: string,
  serviceRoleKey: string,
  ownerId: string,
  since: string,
  subscriptionId: string,
): Promise<PaygUsage> {
  const url = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/get_payg_usage`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      p_owner_id: ownerId,
      p_period_start: since,
      p_subscription_id: subscriptionId,
    }),
  });
  if (!response.ok) throw new Error(`PAYG usage lookup failed: ${response.status}`);
  return (await response.json()) as PaygUsage;
}

/** Keeps the flat-plan path on its existing one-scalar lookup. */
export async function getOwnerBillingUsage(
  supabaseUrl: string,
  serviceRoleKey: string,
  ownerId: string,
  since: string,
  paygSubscriptionId: string | null | undefined,
): Promise<PaygUsage> {
  if (paygSubscriptionId) {
    return getPaygUsage(supabaseUrl, serviceRoleKey, ownerId, since, paygSubscriptionId);
  }
  return {
    views: await sumOwnerWidgetViewsSince(supabaseUrl, serviceRoleKey, ownerId, since),
    cents: 0,
    cycleId: null,
    acceptingViews: false,
  };
}
