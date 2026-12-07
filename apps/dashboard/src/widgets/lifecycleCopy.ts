/**
 * Shared lifecycle copy for the dashboard.
 *
 * The copy is deliberately accurate about the soft-delete contract: embedded
 * sites stop rendering, the widget is hidden from the dashboard, and
 * usage/billing/audit history is preserved — but restoration requires
 * operator/support help. Never imply hard deletion.
 */
/** Accurate soft-delete confirmation copy (shared by card + settings). */
export function deleteWidgetQuestion(name: string): string {
  return (
    `Delete "${name}"? Embedded sites will stop rendering this widget and it will be ` +
    'hidden from your dashboard. Its content, usage, and billing history are preserved. ' +
    'Restoring a deleted widget requires help from support.'
  );
}
