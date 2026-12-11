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
