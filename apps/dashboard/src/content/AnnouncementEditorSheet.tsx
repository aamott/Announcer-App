/**
 * Sheet host for the reusable {@link AnnouncementEditor} (plan:widget-page).
 *
 * New and Edit share one modal grammar: a bottom-anchored sheet on phones that
 * becomes a centered dialog on desktop (the `Sheet` primitive). This replaces
 * the former dialog host — the editing experience is identical across the
 * Content hub and the widget page.
 */
import {
  AnnouncementEditor,
  type AnnouncementEditorProps,
  type AnnouncementFormValues,
} from './AnnouncementEditor.js';
import { Sheet } from '@announceit/ui';
import { FEED_CONTENT } from '@announceit/types';

export interface AnnouncementEditorSheetProps extends Omit<AnnouncementEditorProps, 'onCancel'> {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  /** Sheet heading; defaults reflect create vs edit. */
  readonly title?: string;
  readonly onSubmit: (values: AnnouncementFormValues) => void;
}

export function AnnouncementEditorSheet({
  isOpen,
  onClose,
  title,
  initial,
  ...editorProps
}: AnnouncementEditorSheetProps) {
  // Mount-only-when-open: a closed sheet carries no state, and reopening always
  // starts a fresh editor mount (which is what re-keys the draft baseline).
  if (!isOpen) return null;

  const item = FEED_CONTENT[editorProps.feedType ?? 'announcement'].item;
  const heading = title ?? `${initial ? 'Edit' : 'New'} ${item}`;

  return (
    <Sheet open={isOpen} onClose={onClose} title={heading} closeLabel="Close editor">
      {initial?.agentConnectionName ? (
        <p className="text-caption text-muted">Drafted by {initial.agentConnectionName}</p>
      ) : null}
      <AnnouncementEditor initial={initial} onCancel={onClose} {...editorProps} />
    </Sheet>
  );
}
