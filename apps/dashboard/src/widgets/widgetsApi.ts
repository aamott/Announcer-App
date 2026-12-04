/**
 * Dashboard-side widget service (WP-07).
 *
 * Thin wrapper that resolves the browser Supabase client and delegates to the
 * typed data-access helpers in `@announceit/api-client`. CRUD runs with the
 * caller's anon session; RLS is the authoritative authorization layer. The API
 * worker is reserved for Stripe secret operations and is intentionally NOT used
 * for widget CRUD.
 */
import type { Widget, WidgetConfig } from '@announceit/types';
import {
  cloneWidget as cloneWidgetRow,
  createWidget as createWidgetRow,
  countOwnedWidgets as countOwnedWidgetRows,
  deleteWidget as deleteWidgetRow,
  getWidget as getWidgetRow,
  listWidgets as listWidgetRows,
  renameWidget as renameWidgetRow,
  updateWidgetConfig as updateWidgetConfigRow,
  type CreateWidgetInput,
} from '@announceit/api-client';
import { getDashboardSupabase } from '../auth/supabaseClient.js';
import { invalidateWidgetRoles } from '../auth/widgetMembershipApi.js';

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

export function countOwnedWidgets(ownerId: string): Promise<number> {
  return countOwnedWidgetRows(requireClient(), ownerId);
}

export async function createWidget(input: Omit<CreateWidgetInput, never>): Promise<Widget> {
  const widget = await createWidgetRow(requireClient(), input);
  invalidateWidgetRoles(input.ownerId);
  return widget;
}

export function renameWidget(id: string, name: string): Promise<Widget> {
  return renameWidgetRow(requireClient(), id, name);
}

/** Persists the Design-tab configuration (WP-16) for a widget. */
export function updateWidgetConfig(id: string, config: WidgetConfig): Promise<Widget> {
  return updateWidgetConfigRow(requireClient(), id, config);
}

export async function deleteWidget(id: string): Promise<void> {
  await deleteWidgetRow(requireClient(), id);
  invalidateWidgetRoles();
}

export async function cloneWidget(sourceId: string, ownerId: string): Promise<Widget> {
  const widget = await cloneWidgetRow(requireClient(), sourceId, ownerId);
  invalidateWidgetRoles(ownerId);
  return widget;
}
