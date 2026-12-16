/**
 * Dashboard-side widget service (WP-07).
 *
 * Thin wrapper that resolves the browser Supabase client and delegates to the
 * typed data-access helpers in `@announceit/api-client`. CRUD runs with the
 * caller's anon session; RLS is the authoritative authorization layer. The API
 * worker is used only where the server must be trusted: Stripe secret
 * operations and owner-only lifecycle transitions (status/deleted_at are
 * never browser-writable).
 */
import type { Widget, WidgetConfig, WidgetLifecycleAction } from '@announceit/types';
import {
  cloneWidget as cloneWidgetRow,
  createWidget as createWidgetRow,
  getWidget as getWidgetRow,
  listWidgets as listWidgetRows,
  renameWidget as renameWidgetRow,
  saveReviewedWidgetConfig,
  updateWidgetConfig as updateWidgetConfigRow,
  type CreateWidgetInput,
} from '@announceit/api-client';
import { getDashboardSupabase } from '../auth/supabaseClient.js';
import { invalidateWidgetRoles } from '../auth/widgetMembershipApi.js';
import { transitionWidgetLifecycle } from '../api/lifecycle.js';

/** Error thrown when the dashboard has no configured Supabase client. */
export class WidgetsUnavailableError extends Error {
  constructor() {
    super('Widget storage is not configured. Set VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.');
    this.name = 'WidgetsUnavailableError';
  }
}

/** Returns the configured client or throws a user-actionable error. */
function requireClient() {
  const client = getDashboardSupabase();
  if (!client) throw new WidgetsUnavailableError();
  return client;
}

export function listWidgets(): Promise<Widget[]> {
  return listWidgetRows(requireClient());
}

export function getWidget(id: string): Promise<Widget | null> {
  return getWidgetRow(requireClient(), id);
}

export async function createWidget(input: Omit<CreateWidgetInput, never>): Promise<Widget> {
  const widget = await createWidgetRow(requireClient(), input);
  invalidateWidgetRoles(input.ownerId);
  return widget;
}

export function renameWidget(id: string, name: string): Promise<Widget> {
  return renameWidgetRow(requireClient(), id, name);
}

/** Persists widget configuration with optimistic protection for unrelated fields. */
export function updateWidgetConfig(
  id: string,
  patch: Partial<WidgetConfig>,
  baseConfig: WidgetConfig,
  reviewed = false,
): Promise<Widget> {
  const save = reviewed ? saveReviewedWidgetConfig : updateWidgetConfigRow;
  return save(requireClient(), id, patch, baseConfig);
}

/**
 * Applies an owner-only lifecycle transition through the API worker.
 *
 * There is deliberately no browser hard-delete path: deletion is a soft-delete
 * tombstone (`archived` + `deletedAt`) written by the trusted worker, so
 * embedded sites stop rendering, the widget disappears from customer lists,
 * and usage/billing/audit history is preserved. Restoration of a deleted
 * widget requires operator/support help.
 */
export async function changeWidgetLifecycle(
  id: string,
  action: WidgetLifecycleAction,
): Promise<void> {
  await transitionWidgetLifecycle(id, action);
  invalidateWidgetRoles();
}

/** Soft-deletes a widget (hidden tombstone; see {@link changeWidgetLifecycle}). */
export function deleteWidget(id: string): Promise<void> {
  return changeWidgetLifecycle(id, 'delete');
}

export async function cloneWidget(sourceId: string, ownerId: string): Promise<Widget> {
  const widget = await cloneWidgetRow(requireClient(), sourceId, ownerId);
  invalidateWidgetRoles(ownerId);
  return widget;
}
