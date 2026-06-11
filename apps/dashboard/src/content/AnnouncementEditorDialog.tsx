/**
 * Modal host for the reusable {@link AnnouncementEditor} shell (WP-08).
 *
 * Provides the accessible dialog chrome (overlay, labelled heading, focus
 * affordances) and embeds the editor. Both the Content hub and the widget-detail
 * Content tab open this dialog for create + edit, so the editing experience is
 * identical across surfaces. Modal markup mirrors WP-07's `CreateWidgetWizard`.
 */
import { useId } from 'react';
import {
  AnnouncementEditor,
  type AnnouncementEditorProps,
  type AnnouncementFormValues,
} from './AnnouncementEditor.js';
import styles from './AnnouncementEditorDialog.module.css';

export interface AnnouncementEditorDialogProps
  extends Omit<AnnouncementEditorProps, 'onCancel'> {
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
    <div className={styles.overlay} role="presentation" onClick={onClose}>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <header className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            {heading}
          </h2>
        </header>
        <div className={styles.body}>
          <AnnouncementEditor initial={initial} onCancel={onClose} {...editorProps} />
        </div>
      </div>
    </div>
  );
}
