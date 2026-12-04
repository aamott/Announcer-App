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
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { WidgetConfig, WidgetType } from '@announceit/types';
import { Button, Dialog, StatusMessage } from '@announceit/ui';
import { useAnnouncements } from '../../content/useAnnouncements.js';
import { DesignerNav, type EditorMode } from './DesignerNav.js';
import { DesignerEditor } from './DesignerEditor.js';
import { CodeEditor } from './CodeEditor.js';
import { WidgetPreview, type PreviewContent } from './WidgetPreview.js';
import { useDesignerState } from './useDesignerState.js';
import { selectPreviewAnnouncements, type PreviewViewport } from './preview.js';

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
  // Reuse the dashboard's existing scoped data hook: its query ordering already
  // matches the runtime feed. Selection then applies only published + maxItems,
  // using the in-progress cap so design edits are reflected immediately.
  const {
    announcements,
    loading: announcementsLoading,
    error: announcementsError,
    reload: reloadAnnouncements,
  } = useAnnouncements(widgetId);
  const previewContent = useMemo<PreviewContent>(() => {
    if (announcementsLoading) return { status: 'loading' };
    if (announcementsError) {
      return {
        status: 'error',
        message: announcementsError,
        onRetry: reloadAnnouncements,
      };
    }
    return {
      status: 'ready',
      announcements: selectPreviewAnnouncements(announcements, designer.draft.maxItems),
    };
  }, [
    announcements,
    announcementsError,
    announcementsLoading,
    designer.draft.maxItems,
    reloadAnnouncements,
  ]);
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
    <Dialog size="full" labelledBy={titleId} onKeyDown={onKeyDown}>
      {/* Inner shell: the focus trap's query scope; keeps the stacked column layout. */}
      <div ref={dialogRef} className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
          <h2 id={titleId} className="text-body font-semibold">
            Customize — {widgetName}
          </h2>
          <button
            type="button"
            className={`
              inline-flex size-8 cursor-pointer items-center justify-center rounded-control
              text-title leading-none text-muted
              hover:bg-surface hover:text-foreground
              focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
            `}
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
          <div className="px-4 py-2">
            <StatusMessage tone="error">{error}</StatusMessage>
          </div>
        ) : null}
        {notice && !dirty ? (
          <div className="px-4 py-2">
            <StatusMessage tone="success">{notice}</StatusMessage>
          </div>
        ) : null}

        {pending ? (
          <div
            className="
              flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface
              px-4 py-3 text-caption
            "
            role="alertdialog"
            aria-label="Unsaved changes"
          >
            <span>
              You have unsaved design changes.{' '}
              {pending === 'close' ? 'Close and lose them?' : 'Discard them?'}
            </span>
            <div className="flex gap-2">
              <Button variant="danger" onClick={confirmPending}>
                {pending === 'close' ? 'Close without saving' : 'Yes, discard'}
              </Button>
              <Button variant="secondary" onClick={() => setPending(null)}>
                Keep editing
              </Button>
            </div>
          </div>
        ) : null}

        {/* Top pane: live preview; takes the lion's share of vertical space. */}
        <section
          className="flex min-h-0 grow basis-11/20 max-sm:basis-9/20"
          aria-label="Live preview"
        >
          <WidgetPreview config={designer.draft} content={previewContent} viewport={viewport} />
        </section>

        {/* Bottom pane: Designer or Code editor; scrollable with a sensible minimum height. */}
        <section
          className="
            flex min-h-55 grow basis-9/20 flex-col border-t border-border bg-canvas
            max-sm:basis-11/20
          "
          aria-label={mode === 'code' ? 'Code editor' : 'Design editor'}
        >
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
              onSetRestrictedMessage={designer.setRestrictedMessage}
            />
          ) : (
            <CodeEditor cssText={designer.cssText} onCssChange={designer.setCssText} />
          )}
        </section>
      </div>
    </Dialog>
  );
}
