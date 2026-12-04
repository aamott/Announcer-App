/**
 * Typed access to the API worker's current-user widget membership endpoint.
 *
 * The worker derives this response from `widgets.owner_id` and accepted
 * `widget_collaborators` rows. It is the dashboard's authoritative client-side
 * source for a user's role on a particular widget.
 */
import type { MembershipView } from '@announceit/types';
import { api } from '../api/client.js';

const membershipPath = (widgetId: string) => `/widgets/${encodeURIComponent(widgetId)}/membership`;

/** Returns the current authenticated user's membership for one widget. */
export function fetchWidgetMembership(widgetId: string): Promise<MembershipView> {
  return api.get<MembershipView>(membershipPath(widgetId));
}
