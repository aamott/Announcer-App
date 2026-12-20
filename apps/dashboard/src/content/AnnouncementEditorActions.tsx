/**
 * The announcement editor's fixed action row: Save/Cancel plus the edit-mode
 * destructive delete with its two-step inline confirmation. Presentational —
 * the parent wires submit, cancel, and confirmed-delete behavior.
 */
import { Button } from '@announceit/ui';

export interface AnnouncementEditorActionsProps {
  readonly busy: boolean;
  /** Full submit gating (valid fields, not busy, no pending draft review). */
  readonly submitDisabled: boolean;
  readonly submitLabel: string;
  readonly onCancel?: (() => void) | undefined;
  /** Edit mode only — its presence renders the destructive delete action. */
  readonly onDelete?: (() => void) | undefined;
  readonly deleteArmed: boolean;
  readonly onDeleteArmedChange: (armed: boolean) => void;
  /** Confirmed delete: the parent clears the draft and invokes `onDelete`. */
  readonly onConfirmDelete: () => void;
}

export function AnnouncementEditorActions({
  busy,
  submitDisabled,
  submitLabel,
  onCancel,
  onDelete,
  deleteArmed,
  onDeleteArmedChange,
  onConfirmDelete,
}: AnnouncementEditorActionsProps) {
  // Destructive delete action (edit mode only) with two-step inline confirm.
  let deleteActionNode = null;
  if (onDelete && deleteArmed) {
    deleteActionNode = (
      <span className="ml-auto flex items-center gap-2">
        <span className="text-micro font-semibold text-danger">Delete this?</span>
        <button
          type="button"
          className="cursor-pointer text-caption font-semibold text-danger underline"
          disabled={busy}
          onClick={onConfirmDelete}
        >
          Yes, delete
        </button>
        <button
          type="button"
          className="cursor-pointer text-caption font-semibold text-foreground underline"
          disabled={busy}
          onClick={() => onDeleteArmedChange(false)}
        >
          Keep
        </button>
      </span>
    );
  } else if (onDelete) {
    deleteActionNode = (
      <button
        type="button"
        className="ml-auto cursor-pointer text-caption font-semibold text-danger"
        disabled={busy}
        onClick={() => onDeleteArmedChange(true)}
      >
        Delete…
      </button>
    );
  }

  /*
   * Fixed action row: sticky-bottom inside the sheet's scrolling body so
   * Save stays reachable over the phone keyboard and on long forms.
   */
  return (
    <div
      className="
        sticky bottom-0 mt-2 flex items-center gap-2 border-t border-border bg-surface pt-3 pb-1
      "
    >
      <Button type="submit" disabled={submitDisabled}>
        {busy ? 'Saving…' : submitLabel}
      </Button>
      {onCancel ? (
        <Button variant="secondary" type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      ) : null}
      {deleteActionNode}
    </div>
  );
}
