/**
 * Cleanup helpers for disposable objects created by browser specs.
 *
 * Cleanup uses the same dev-project guard and service key as global setup, but
 * only soft-deletes rows the spec itself created. It never hard-deletes usage
 * or audit history and never targets the persistent seeded widget fixture.
 */
import { readE2eEnv, requireDevProject } from '../../scripts/ensure-e2e-users.mjs';

/** Soft-delete a widget created by the widget-creation spec. */
export async function retireCreatedWidget(widgetId: string, widgetName: string): Promise<void> {
  if (!widgetName.startsWith('E2E Widget ')) {
    throw new Error(`Refusing to clean up unexpected widget name: ${widgetName}`);
  }
  const env = readE2eEnv();
  if (!env) throw new Error('Missing .env.e2e while cleaning up an E2E widget.');
  const { url, serviceKey } = requireDevProject(env);
  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };
  const queryUrl =
    `${url}/rest/v1/widgets?id=eq.${encodeURIComponent(widgetId)}` +
    '&select=id,name,deleted_at&limit=1';
  const lookup = await fetch(queryUrl, { headers });
  if (!lookup.ok) {
    throw new Error(`E2E widget cleanup lookup failed (HTTP ${lookup.status}).`);
  }
  const rows = (await lookup.json()) as Array<{ name?: string; deleted_at?: string | null }>;
  const widget = rows[0];
  if (!widget || widget.deleted_at) return;
  if (widget.name !== widgetName) {
    throw new Error(`Refusing to clean up widget ${widgetId}: the created name does not match.`);
  }

  const retired = await fetch(`${url}/rest/v1/widgets?id=eq.${encodeURIComponent(widgetId)}`, {
    method: 'PATCH',
    headers: { ...headers, Prefer: 'return=minimal' },
    body: JSON.stringify({ status: 'archived', deleted_at: new Date().toISOString() }),
  });
  if (!retired.ok) {
    throw new Error(`E2E widget cleanup failed (HTTP ${retired.status}).`);
  }
}
