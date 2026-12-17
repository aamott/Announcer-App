/**
 * Routed, full-screen Widget Designer shell (plan:designer-route).
 *
 * This is the modal-less successor to the retired designer dialog: a normal
 * dedicated page with the control column and preview stage side-by-side on desktop and
 * honestly stacked/horizontally-scrollable on phones. It preserves the proven
 * internals — shared draft state, code/token sync, sandboxed renderer preview —
 * while keeping Save one logical design-config persistence operation.
 * Settings-owned operational fields are carried through untouched, are not
 * editable here, and survive concurrent Settings writes through the shared
 * optimistic merge helper. Presentation counts are Designer-owned.
 */
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { useBlocker } from 'react-router-dom';
import { isFeedWidgetType, type WidgetConfig, type WidgetType } from '@announceit/types';
import { ConfirmDialog, Spinner, StatusMessage, cn } from '@announceit/ui';
import { useAnnouncements } from '../../content/useAnnouncements.js';
import { useSession } from '../../auth/SessionContext.js';
import { DesignerNav, type EditorMode } from './DesignerNav.js';
import { DesignerEditor, type DesignPanel } from './DesignerEditor.js';
import { WidgetPreview, type PreviewContent } from './WidgetPreview.js';
import type { WidgetDesignPatch } from './config.js';
import { useDesignerState } from './useDesignerState.js';
import { selectPreviewAnnouncements, type PreviewViewport } from './preview.js';
import { usePreviewPreferences } from './previewPreferences.js';
import { composeCss, managedTokenOffset, replaceManagedTokens } from './codeSync.js';
import { editCssOverride } from './cssOverrides.js';
import { downloadLocalDesign, readLocalDesign } from './downloadPreview.js';
import { useMediaQuery } from './useMediaQuery.js';
import { CodeTools } from './CodeTools.js';
import type { CodeEditorHandle } from './CodeEditor.js';
import type { PreviewPartId } from './previewInspection.js';

export interface WidgetDesignerProps {
  readonly widgetId: string;
  readonly widgetName: string;
  readonly config: WidgetConfig;
  readonly widgetType?: WidgetType;
  readonly active?: boolean;
  /** Editors/owners receive edit controls; other deep-linked roles get read-only. */
  readonly canEdit: boolean;
  /** Persists the config and returns the authoritative saved document; rejects to surface an error. */
  readonly onSave: (patch: WidgetDesignPatch, reviewed?: WidgetConfig) => Promise<WidgetConfig>;
}

// Monaco is large even when self-hosted; design-mode users should not download
// it until they explicitly open Code mode.
const LazyCodeEditor = lazy(() =>
  import('./CodeEditor.js').then((module) => ({ default: module.CodeEditor })),
);

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Failed to save changes.';
}

/**
 * Tracks the visual viewport so phone keyboards shrink the designer root
 * instead of pushing the fixed header/divider/editor composition off screen.
 * The editor itself is never remounted, so focus, selection, dirty state, and
 * preview state survive keyboard close.
 */
function useVisualViewportHeight(enabled: boolean): number | null {
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !window.visualViewport) {
      setHeight(null);
      return;
    }
    const viewport = window.visualViewport;
    const update = () => setHeight(Math.round(viewport.height));
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, [enabled]);

  return height;
}

/** The complete designer surface for one loaded widget. */
export function WidgetDesigner({
  widgetId,
  widgetName,
  config,
  widgetType = 'announcement',
  active = false,
  canEdit,
  onSave,
}: WidgetDesignerProps) {
  const designer = useDesignerState(config);
  const { user } = useSession();
  const {
    announcements,
    loading: announcementsLoading,
    error: announcementsError,
    reload: reloadAnnouncements,
  } = useAnnouncements(widgetId, isFeedWidgetType(widgetType));

  const compactViewport = useMediaQuery('(max-width: 1023px)');
  const [viewport, setViewport] = useState<PreviewViewport>(compactViewport ? 'mobile' : 'desktop');
  const [previewReloadKey, setPreviewReloadKey] = useState(0);
  const [mode, setMode] = useState<EditorMode>('design');
  const [designPanel, setDesignPanel] = useState<DesignPanel>('theme');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [previewWithoutCustomCss, setPreviewWithoutCustomCss] = useState(false);
  const codeEditorRef = useRef<CodeEditorHandle | null>(null);
  const previewFile = useRef<HTMLInputElement | null>(null);
  const [reviewedConfig, setReviewedConfig] = useState<WidgetConfig | null>(null);
  const [codePanel, setCodePanel] = useState<'current' | 'overrides'>('current');
  const [openedOverrides, setOpenedOverrides] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [inspectedPart, setInspectedPart] = useState<PreviewPartId | undefined>();
  const [codeLocation, setCodeLocation] = useState<{ offset: number } | null>(null);
  const preferences = usePreviewPreferences(user?.id ?? null);
  const visualViewportHeight = useVisualViewportHeight(compactViewport);
  const keyboardOpen =
    compactViewport &&
    visualViewportHeight !== null &&
    window.innerHeight - visualViewportHeight > 100;
  const compactCodeKeyboard = mode === 'code' && codePanel === 'overrides' && keyboardOpen;
  const previewInspecting = canEdit && mode === 'code' && !keyboardOpen && inspecting;

  const dirty = designer.dirty;
  const draftRef = useRef(designer.draft);
  useEffect(() => {
    draftRef.current = designer.draft;
  }, [designer.draft]);
  const blocker = useBlocker(canEdit && dirty);

  const previewContent = useMemo<PreviewContent>(() => {
    if (widgetType === 'callout') return { status: 'ready', announcements: [] };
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
      // Include-up-to is Designer-owned, so the preview follows the in-progress
      // draft exactly like layout and visual tokens do.
      announcements: selectPreviewAnnouncements(announcements, designer.draft, Date.now()),
    };
  }, [
    announcements,
    announcementsError,
    announcementsLoading,
    designer.draft,
    reloadAnnouncements,
    widgetType,
  ]);

  const previewConfig = useMemo<WidgetConfig>(
    () => (previewWithoutCustomCss ? { ...designer.draft, customCss: null } : designer.draft),
    [designer.draft, previewWithoutCustomCss],
  );
  const savedDesign = { id: widgetId, type: widgetType, config: designer.saved };

  async function downloadLocalPreview() {
    setError(null);
    try {
      await downloadLocalDesign(savedDesign);
    } catch (downloadError) {
      setError(messageOf(downloadError));
    }
  }

  async function importLocalPreview(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || dirty || saving) return;
    setError(null);
    try {
      const changes = await readLocalDesign(file, savedDesign);
      if (draftRef.current !== designer.draft) {
        throw new Error(
          'The draft changed while importing. Save or discard those edits and try again.',
        );
      }
      designer.setCssText(composeCss(changes.tokens, changes.customCss));
      setReviewedConfig(designer.saved);
      setPreviewWithoutCustomCss(false);
      setMode('code');
    } catch (importError) {
      setError(messageOf(importError));
    }
  }

  function showCodeLocation(offset: number) {
    showCodePanel('overrides');
    setCodeLocation({ offset });
  }

  function editRule(prelude: string, rule: string) {
    const edit = editCssOverride(designer.cssText, prelude, rule);
    if (edit.source !== designer.cssText) designer.setCssText(edit.source);
    showCodeLocation(edit.offset);
  }

  function editToken(key: string, value: string) {
    const existing = Object.hasOwn(designer.draft.tokens, key);
    const source = existing
      ? designer.cssText
      : replaceManagedTokens(designer.cssText, { ...designer.draft.tokens, [key]: value });
    if (!existing) designer.setToken(key, value);
    showCodeLocation(managedTokenOffset(source, key));
  }

  function toggleInspection(active: boolean) {
    setInspecting(active);
    setInspectedPart(undefined);
  }

  function changeMode(next: EditorMode) {
    toggleInspection(false);
    setMode(next);
  }

  function showCodePanel(panel: 'current' | 'overrides') {
    setCodePanel(panel);
    setCodeLocation(null);
    if (panel === 'overrides') setOpenedOverrides(true);
  }

  const handleSave = useCallback(async () => {
    if (!canEdit || saving || !designer.dirty) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      // The persistence layer may merge this design patch with a concurrent
      // Settings write; commit the authoritative document it returns rather
      // than the pre-merge draft.
      const savedConfig = reviewedConfig
        ? await onSave(designer.patch, reviewedConfig)
        : await onSave(designer.patch);
      designer.commit(savedConfig);
      setReviewedConfig(null);
      setNotice(active ? 'Saved. Your live embed now uses this design.' : 'Widget design saved.');
    } catch (saveError) {
      setError(messageOf(saveError));
    } finally {
      setSaving(false);
    }
  }, [active, canEdit, designer, onSave, reviewedConfig, saving]);

  // Ctrl/Cmd+S is global to the routed designer. Monaco additionally registers
  // the same command internally because it can swallow key events before bubbling.
  useEffect(() => {
    if (!canEdit) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void handleSave();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [canEdit, handleSave]);

  // Browser/tab close guard. Router navigation uses useBlocker below; this is
  // the separate unload boundary React Router cannot intercept.
  useEffect(() => {
    if (!canEdit || !dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [canEdit, dirty]);

  // Mobile browsers usually scroll focused inputs into view, but fixed
  // visual-viewport compositions are inconsistent. Reassert proximity after a
  // keyboard resize without remounting the editor or losing selection state.
  useEffect(() => {
    if (mode !== 'design' || !keyboardOpen) return;
    const active = document.activeElement;
    if (
      active instanceof HTMLElement &&
      active.matches('input, textarea, select, [contenteditable="true"]')
    ) {
      active.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  }, [mode, keyboardOpen, visualViewportHeight]);

  const requestDiscard = useCallback(() => {
    if (dirty) setDiscardOpen(true);
  }, [dirty]);

  const confirmDiscard = useCallback(() => {
    designer.reset();
    setReviewedConfig(null);
    setDiscardOpen(false);
    setError(null);
    setNotice(null);
  }, [designer]);

  function reloadPreview() {
    setPreviewReloadKey((key) => key + 1);
    if (isFeedWidgetType(widgetType)) reloadAnnouncements();
  }

  return (
    <div
      className="flex h-dvh flex-col overflow-hidden bg-canvas text-foreground"
      style={visualViewportHeight !== null ? { height: `${visualViewportHeight}px` } : undefined}
    >
      <DesignerNav
        widgetId={widgetId}
        widgetName={widgetName}
        mode={mode}
        onModeChange={changeMode}
        dirty={dirty}
        saving={saving}
        canEdit={canEdit}
        onSave={() => void handleSave()}
        onDiscard={requestDiscard}
        previewWithoutCustomCss={previewWithoutCustomCss}
        onTogglePreviewWithoutCustomCss={() => setPreviewWithoutCustomCss((value) => !value)}
        active={active}
        onDownloadPreview={() => void downloadLocalPreview()}
        onImportPreview={() => previewFile.current?.click()}
        viewport={viewport}
        onViewportChange={setViewport}
        preferences={preferences}
        onReloadPreview={reloadPreview}
        visualViewportHeight={visualViewportHeight}
      />
      {canEdit && (
        <input
          ref={previewFile}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => void importLocalPreview(event)}
        />
      )}
      {reviewedConfig && dirty && (
        <div
          className={keyboardOpen ? 'sr-only' : 'border-b border-border px-3 py-2 text-caption'}
          role="status"
        >
          Review the imported CSS in the preview before saving.
          {active && ' Saving updates the live widget.'}
        </div>
      )}

      {error ? (
        <div
          className={
            keyboardOpen ? 'sr-only' : 'border-b border-border bg-canvas px-3 py-2 md:px-4'
          }
        >
          <StatusMessage tone="error">{error}</StatusMessage>
        </div>
      ) : null}
      {notice && !dirty ? (
        <div
          className={
            keyboardOpen ? 'sr-only' : 'border-b border-border bg-canvas px-3 py-2 md:px-4'
          }
        >
          <StatusMessage tone="success">{notice}</StatusMessage>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {canEdit ? (
          <aside
            className={cn(
              `
                order-2 flex min-h-0 w-full flex-col border-t border-border bg-surface
                lg:order-1 lg:w-84 lg:shrink-0 lg:overflow-hidden lg:border-t-0 lg:border-r
                xl:w-120
              `,
              keyboardOpen ? 'flex-1 border-t-0' : 'max-lg:h-1/2',
            )}
            aria-label={mode === 'code' ? 'Custom CSS editor' : 'Design controls'}
          >
            {mode === 'design' ? (
              <DesignerEditor
                config={designer.draft}
                widgetId={widgetId}
                widgetType={widgetType}
                onSelectTheme={designer.setThemeId}
                onSetToken={designer.setToken}
                onResetToken={designer.resetToken}
                onResetTokens={designer.resetTokens}
                onOpenCode={() => {
                  showCodePanel('overrides');
                  setMode('code');
                }}
                panel={designPanel}
                onPanelChange={setDesignPanel}
                compact={keyboardOpen}
                previewWithoutCustomCss={previewWithoutCustomCss}
                onPresentationChange={designer.setPresentation}
              />
            ) : (
              <>
                <CodeTools
                  config={designer.draft}
                  widgetType={widgetType}
                  panel={codePanel}
                  onPanelChange={showCodePanel}
                  onEdit={editRule}
                  onEditToken={editToken}
                  onInsert={(text) => codeEditorRef.current?.insertText(text)}
                  hidden={compactCodeKeyboard}
                  inspection={{
                    active: inspecting,
                    part: inspectedPart,
                    onActiveChange: toggleInspection,
                    onPartChange: setInspectedPart,
                  }}
                />
                {openedOverrides && (
                  <div
                    className={
                      codePanel === 'overrides' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'
                    }
                  >
                    <Suspense fallback={<Spinner label="Loading code editor" />}>
                      <LazyCodeEditor
                        ref={codeEditorRef}
                        cssText={designer.cssText}
                        compact={compactCodeKeyboard}
                        location={codeLocation}
                        autoFocus={codePanel === 'overrides'}
                        onCssChange={designer.setCssText}
                        onSave={() => void handleSave()}
                      />
                    </Suspense>
                  </div>
                )}
              </>
            )}
          </aside>
        ) : (
          <aside
            className="
              order-2 flex w-full shrink-0 flex-col border-t border-border bg-surface
              lg:order-1 lg:min-h-0 lg:w-84 lg:border-t-0 lg:border-r
              xl:w-120
            "
            aria-label="Read-only design information"
          >
            <div className="grid gap-3 p-4 text-caption text-muted">
              <h2 className="m-0 text-caption font-semibold text-foreground">Design preview</h2>
              <p className="m-0">
                You can inspect this widget&apos;s design, but only the widget owner or an editor
                can change it. Editing controls and Save are hidden for your role.
              </p>
              <p className="m-0 text-micro">
                Device and page-context controls are preview-only and never change the widget.
              </p>
            </div>
          </aside>
        )}

        <main
          className="order-1 flex min-h-0 min-w-0 flex-1 flex-col lg:order-2"
          style={keyboardOpen ? { height: 'clamp(64px, 28%, 160px)', flex: 'none' } : undefined}
          aria-label="Preview"
        >
          <WidgetPreview
            config={previewConfig}
            widgetType={widgetType}
            content={previewContent}
            viewport={viewport}
            pageContext={preferences.context}
            customColor={preferences.customColor}
            reloadKey={previewReloadKey}
            compact={keyboardOpen}
            inspecting={previewInspecting}
            onInspectPart={setInspectedPart}
          />
          {keyboardOpen && (
            <div
              className="shrink-0"
              style={{
                height: '5px',
                background:
                  'linear-gradient(to bottom, rgba(255,255,255,0.72), rgba(31,35,40,0.38))',
                boxShadow: '0 1px 0 rgba(255,255,255,0.28) inset',
              }}
              aria-hidden="true"
            />
          )}
        </main>
      </div>

      <ConfirmDialog
        open={discardOpen}
        title="Discard unsaved design changes?"
        description="Your theme, token, and custom-CSS edits since the last save will be lost. The live embed is unchanged until you save."
        confirmLabel="Yes, discard"
        cancelLabel="Keep editing"
        destructive
        onConfirm={confirmDiscard}
        onCancel={() => setDiscardOpen(false)}
      />

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title="Leave without saving?"
        description="You have unsaved design changes. Leaving the designer now will lose them; the live embed will keep the last saved design."
        confirmLabel="Leave without saving"
        cancelLabel="Keep editing"
        destructive
        onConfirm={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      />
    </div>
  );
}
