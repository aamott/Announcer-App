/**
 * Modal host for the reusable {@link AnnouncementEditor} shell (WP-08).
 *
 * Provides the accessible dialog chrome (overlay, labelled heading, focus
 * affordances) and embeds the editor. Both the Content hub and the widget-detail
 * Content tab open this dialog for create + edit, so the editing experience is
 * identical across surfaces. Modal markup mirrors WP-07's `CreateWidgetWizard`.
 */
import { useId } from 'react';
import { Dialog } from '@announceit/ui';
import {
  AnnouncementEditor,
  type AnnouncementEditorProps,
  type AnnouncementFormValues,
} from './AnnouncementEditor.js';

export interface AnnouncementEditorDialogProps extends Omit<AnnouncementEditorProps, 'onCancel'> {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  /** Dialog heading; defaults reflect create vs edit. */
  readonly title?: string;
  readonly onSubmit: (values: AnnouncementFormValues) => void;
}

export function AnnouncementEditorDialog({
  isOpen,
  onClose,
  title,
  initial,
  ...editorProps
}: AnnouncementEditorDialogProps) {
  const titleId = useId();
  if (!isOpen) return null;

  const heading = title ?? (initial ? 'Edit announcement' : 'New announcement');

  return (
    <Dialog labelledBy={titleId} size="modal">
      <header className="flex flex-col gap-1">
        <h2 id={titleId} className="text-heading">
          {heading}
        </h2>
      </header>
      <div className="flex flex-col gap-4">
        <AnnouncementEditor initial={initial} onCancel={onClose} {...editorProps} />
      </div>
    </Dialog>
  );
}
