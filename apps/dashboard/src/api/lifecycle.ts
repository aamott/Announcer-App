/**
 * Dashboard client for owner-only widget lifecycle transitions.
 *
 * All lifecycle mutations go through the API worker (`POST /widgets/:id/lifecycle`)
 * — never direct PostgREST writes, which cannot touch lifecycle columns
 * (migration 0009). The worker authenticates the bearer user and re-checks
 * ownership server-side; non-owner collaborators get a typed 403.
 */
import type {
  WidgetLifecycleAction,
  WidgetLifecycleRequest,
  WidgetLifecycleResponse,
} from '@announceit/types';
import { api } from './client.js';

/**
 * Applies a lifecycle transition to a widget.
 *
 * @param widgetId - The widget to transition.
 * @param action - `activate` (publish/restore), `draft` (unpublish),
 *   `archive` (retire, restorable), or `delete` (soft-delete tombstone:
 *   hidden, history-preserving, operator-restore-only).
 */
export function transitionWidgetLifecycle(
  widgetId: string,
  action: WidgetLifecycleAction,
): Promise<WidgetLifecycleResponse> {
  const body: WidgetLifecycleRequest = { action };
  return api.post<WidgetLifecycleResponse>(
    `/widgets/${encodeURIComponent(widgetId)}/lifecycle`,
    body,
  );
}
