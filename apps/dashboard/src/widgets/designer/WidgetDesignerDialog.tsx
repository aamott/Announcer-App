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
import type { WidgetConfig, WidgetType } from '@announceit/types';
import { StatusMessage } from '@announceit/ui';
import { DesignerNav, type EditorMode } from './DesignerNav.js';
import { DesignerEditor } from './DesignerEditor.js';
import { CodeEditor } from './CodeEditor.js';
import { WidgetPreview } from './WidgetPreview.js';
import { useDesignerState } from './useDesignerState.js';
import { SAMPLE_ANNOUNCEMENTS, type PreviewViewport } from './preview.js';
import styles from './WidgetDesignerDialog.module.css';

export interface WidgetDesignerDialogProps {
  readonly widgetId: string;
  readonly widgetName: string;
  readonly widgetType: WidgetType;
  readonly config: WidgetConfig;
  readonly onClose: () => void;
  /** Persists the config; rejects to surface an error without closing. */
  readonly onSave: (config: WidgetConfig) => Promise<void>;
  /** Persists a renamed widget; rejects to surface an error without closing. */
  readonly onRename: (name: string) => Promise<void>;
}

/** CSS selector for the focusable elements used by the focus trap. */
const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

export function WidgetDesignerDialog({
  widgetId,
  widgetName,
  widgetType,
  config,
  onClose,
  onSave,
  onRename,
}: WidgetDesignerDialogProps) {
  const designer = useDesignerState(config);
  const [viewport, setViewport] = useState<PreviewViewport>('desktop');
  const [mode, setMode] = useState<EditorMode>('design');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Widget-name draft (Basics tab). Tracked locally; persisted only on Save.
  const [savedName, setSavedName] = useState(widgetName);
  const [nameDraft, setNameDraft] = useState(widgetName);
  // A close/discard intent awaiting confirmation because of unsaved changes.
  const [pending, setPending] = useState<'close' | 'discard' | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const nameValue = nameDraft.trim();
  const nameValid = nameValue.length > 0;
  const nameDirty = nameValue !== savedName;
  // Combined unsaved state across the config draft AND the name draft.
  const dirty = designer.dirty || nameDirty;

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

  const discardLocal = useCallback(() => {
    designer.reset();
    setNameDraft(savedName);
  }, [designer, savedName]);

  const requestDiscard = useCallback(() => {
    if (dirty) {
      setPending('discard');
      return;
    }
    discardLocal();
  }, [dirty, discardLocal]);

  const confirmPending = useCallback(() => {
    if (pending === 'close') {
      setPending(null);
      onClose();
    } else if (pending === 'discard') {
      discardLocal();
      setPending(null);
      setNotice(null);
      setError(null);
    }
  }, [pending, onClose, discardLocal]);

  const handleSave = useCallback(async () => {
    if (!nameValid) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    const persisted = designer.toPersisted();
    try {
      // Persist ONLY what changed to keep API usage minimal (separate endpoints;
      // there is no combined patch). Rename first so a partial failure doesn't
      // re-issue it on retry.
      if (nameDirty) {
        await onRename(nameValue);
        setSavedName(nameValue);
        setNameDraft(nameValue);
      }
      if (designer.dirty) {
        await onSave(persisted);
      }
      designer.commit(persisted);
      setNotice('Changes saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  }, [designer, onSave, onRename, nameDirty, nameValid, nameValue]);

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
          canSave={nameValid}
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
              name={nameDraft}
              onNameChange={setNameDraft}
              widgetType={widgetType}
              widgetId={widgetId}
              onSetMaxItems={designer.setMaxItems}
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
