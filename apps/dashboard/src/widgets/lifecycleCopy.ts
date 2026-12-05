/**
 * Shared lifecycle copy + presentation helpers for the dashboard.
 *
 * The copy is deliberately accurate about the soft-delete contract: embedded
 * sites stop rendering, the widget is hidden from the dashboard, and
 * usage/billing/audit history is preserved — but restoration requires
 * operator/support help. Never imply hard deletion.
 */
import type { WidgetStatus } from '@announceit/types';
import type { BadgeTone } from '@announceit/ui';

/** Badge tone per lifecycle status (`active` is never badged — it is the norm). */
export function lifecycleStatusBadgeTone(status: WidgetStatus): BadgeTone {
  switch (status) {
    case 'draft':
      return 'warning';
    case 'archived':
      return 'neutral';
    case 'active':
    default:
      return 'success';
  }
}

/** One-line owner-facing description of each lifecycle status. */
export function lifecycleStatusDescription(status: WidgetStatus): string {
  switch (status) {
    case 'draft':
      return 'Draft widgets are hidden from your embedded sites — visitors see nothing yet.';
    case 'archived':
      return 'Archived widgets no longer render on embedded sites. You can restore them anytime.';
    case 'active':
    default:
      return 'Active widgets render on your embedded sites.';
  }
}

/** Accurate soft-delete confirmation copy (shared by card + settings). */
export function deleteWidgetQuestion(name: string): string {
  return (
    `Delete "${name}"? Embedded sites will stop rendering this widget and it will be ` +
    'hidden from your dashboard. Its content, usage, and billing history are preserved. ' +
    'Restoring a deleted widget requires help from support.'
  );
}
