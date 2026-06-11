/**
 * Widget Designer modal dialog (WP-16).
 *
 * The central customiser UI from the owner's spec: a full-screen modal with a
 * stacked vertical layout — Navigation pane (controls) → Preview (top) → Editor
 * (bottom). The editor toggles between the tabbed Designer and the Monaco code
 * editor; both stay in sync with each other and with the live, client-side
 * preview via the shared draft in {@link useDesignerState}.
 *
 * Accessibility: `role="dialog"` + `aria-modal`, labelled by its title, focus is
 * trapped while open and restored on close, and Escape closes (guarded by an
 * unsaved-changes confirmation). Save/Discard live in the navigation pane.
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { WidgetConfig } from '@announceit/types';
import { StatusMessage } from '@announceit/ui';
import { DesignerNav, type EditorMode } from './DesignerNav.js';
import { DesignerEditor } from './DesignerEditor.js';
import { CodeEditor } from './CodeEditor.js';
import { WidgetPreview } from './WidgetPreview.js';
import { useDesignerState } from './useDesignerState.js';
import { SAMPLE_ANNOUNCEMENTS, type PreviewViewport } from './preview.js';
import styles from './WidgetDesignerDialog.module.css';

export interface WidgetDesignerDialogProps {
  readonly widgetName: string;
  readonly config: WidgetConfig;
  readonly onClose: () => void;
  /** Persists the config; rejects to surface an error without closing. */
  readonly onSave: (config: WidgetConfig) => Promise<void>;
}

/** CSS selector for the focusable elements used by the focus trap. */
const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

export function WidgetDesignerDialog({
  widgetName,
  config,
  onClose,
  onSave,
}: WidgetDesignerDialogProps) {
  const designer = useDesignerState(config);
  const [viewport, setViewport] = useState<PreviewViewport>('desktop');
  const [mode, setMode] = useState<EditorMode>('design');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // A close/discard intent awaiting confirmation because of unsaved changes.
  const [pending, setPending] = useState<'close' | 'discard' | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const { dirty } = designer;

  // Remember the trigger so focus can be restored when the dialog closes.
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    // Move focus into the dialog on open.
    const first = dialogRef.current?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    return () => restoreFocusRef.current?.focus?.();
  }, []);

  const requestClose = useCallback(() => {
    if (dirty) {
      setPending('close');
      return;
    }
    onClose();
  }, [dirty, onClose]);

  const requestDiscard = useCallback(() => {
    if (dirty) {
      setPending('discard');
      return;
    }
    designer.reset();
  }, [dirty, designer]);

  const confirmPending = useCallback(() => {
    if (pending === 'close') {
      setPending(null);
      onClose();
    } else if (pending === 'discard') {
      designer.reset();
      setPending(null);
      setNotice(null);
      setError(null);
    }
  }, [pending, onClose, designer]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    const persisted = designer.toPersisted();
    try {
      await onSave(persisted);
      designer.commit(persisted);
      setNotice('Design saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save design.');
    } finally {
      setSaving(false);
    }
  }, [designer, onSave]);

  // Escape to close + a simple focus trap on Tab.
  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        requestClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    },
    [requestClose],
  );

  return (
    <div className={styles.overlay}>
      <div
        ref={dialogRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
      >
        <header className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            Customize — {widgetName}
          </h2>
          <button
            type="button"
            className={styles.close}
            aria-label="Close designer"
            onClick={requestClose}
          >
            ×
          </button>
        </header>

        <DesignerNav
          viewport={viewport}
          onViewportChange={setViewport}
          mode={mode}
          onModeChange={setMode}
          onSave={handleSave}
          onDiscard={requestDiscard}
          dirty={dirty}
          saving={saving}
        />

        {error ? (
          <div className={styles.banner}>
            <StatusMessage tone="error">{error}</StatusMessage>
          </div>
        ) : null}
        {notice && !dirty ? (
          <div className={styles.banner}>
            <StatusMessage tone="success">{notice}</StatusMessage>
          </div>
        ) : null}

        {pending ? (
          <div className={styles.confirm} role="alertdialog" aria-label="Unsaved changes">
            <span>
              You have unsaved design changes.{' '}
              {pending === 'close' ? 'Close and lose them?' : 'Discard them?'}
            </span>
            <div className={styles.confirmActions}>
              <button type="button" className={styles.confirmDanger} onClick={confirmPending}>
                {pending === 'close' ? 'Close without saving' : 'Yes, discard'}
              </button>
              <button
                type="button"
                className={styles.confirmCancel}
                onClick={() => setPending(null)}
              >
                Keep editing
              </button>
            </div>
          </div>
        ) : null}

        {/* Top pane: live preview. */}
        <section className={styles.preview} aria-label="Live preview">
          <WidgetPreview
            config={designer.draft}
            announcements={SAMPLE_ANNOUNCEMENTS}
            viewport={viewport}
          />
        </section>

        {/* Bottom pane: Designer or Code editor. */}
        <section className={styles.editorPane} aria-label={mode === 'code' ? 'Code editor' : 'Design editor'}>
          {mode === 'design' ? (
            <DesignerEditor
              config={designer.draft}
              onSelectTheme={designer.setThemeId}
              onSetToken={designer.setToken}
            />
          ) : (
            <CodeEditor
              cssText={designer.cssText}
              htmlText={designer.htmlText}
              onCssChange={designer.setCssText}
              onHtmlChange={designer.setHtmlText}
            />
          )}
        </section>
      </div>
    </div>
  );
}
