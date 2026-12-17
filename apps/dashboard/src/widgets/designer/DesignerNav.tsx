import { useId } from 'react';
import { Link } from 'react-router-dom';
import { Button, Select, cn, dropdownMenuItemVariants } from '@announceit/ui';
import { BackArrowIcon } from '../../pages/widget/widgetIcons.js';
import { SegmentedRadioGroup } from './SegmentedRadioGroup.js';
import { DiscardIcon, SaveIcon } from './icons.js';
import { PREVIEW_WIDTHS, type PreviewViewport } from './preview.js';
import type { PreviewPageContext, UsePreviewPreferencesResult } from './previewPreferences.js';

/** Which editor surface is active in the designer's left column. */
export type EditorMode = 'design' | 'code';

export interface DesignerNavProps {
  readonly widgetId: string;
  readonly widgetName: string;
  readonly mode: EditorMode;
  readonly onModeChange: (mode: EditorMode) => void;
  readonly dirty: boolean;
  readonly saving: boolean;
  readonly canEdit: boolean;
  readonly onSave: () => void;
  readonly onDiscard: () => void;
  readonly previewWithoutCustomCss: boolean;
  readonly onTogglePreviewWithoutCustomCss: () => void;
  readonly active: boolean;
  readonly onDownloadPreview: () => void;
  readonly onImportPreview: () => void;
  readonly viewport: PreviewViewport;
  readonly onViewportChange: (viewport: PreviewViewport) => void;
  readonly preferences: UsePreviewPreferencesResult;
  readonly onReloadPreview: () => void;
  readonly visualViewportHeight: number | null;
}

const compactButtonClasses =
  'h-6 gap-1.5 rounded-control px-3 py-0 text-micro md:h-8 md:text-caption';

export function DesignerNav({
  widgetId,
  widgetName,
  mode,
  onModeChange,
  dirty,
  saving,
  canEdit,
  onSave,
  onDiscard,
  previewWithoutCustomCss,
  onTogglePreviewWithoutCustomCss,
  active,
  onDownloadPreview,
  onImportPreview,
  viewport,
  onViewportChange,
  preferences,
  onReloadPreview,
  visualViewportHeight,
}: DesignerNavProps) {
  const optionsId = useId();
  const itemClassName = dropdownMenuItemVariants();
  const availableHeight = visualViewportHeight === null ? '100dvh' : `${visualViewportHeight}px`;
  return (
    <header
      className="
        sticky top-0 z-30 flex h-8 shrink-0 items-center gap-1.5 border-b border-border bg-canvas
        px-2
        md:h-14 md:gap-3 md:px-4
      "
    >
      <Link
        to={`/widgets/${widgetId}`}
        className="
          flex h-6 shrink-0 items-center gap-1.5 rounded-control px-2 text-micro font-semibold
          text-muted transition-feedback
          hover:text-foreground
          focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
          md:h-8 md:text-caption
        "
        aria-label={`Back to ${widgetName}`}
      >
        <BackArrowIcon className="size-4" />
        <span className="hidden max-w-48 truncate sm:inline">{widgetName}</span>
      </Link>
      <span className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
      <h1
        className="
          m-0 min-w-0 flex-1 truncate text-caption font-semibold text-foreground
          md:text-body
        "
      >
        <span className="md:hidden">Customize</span>
        <span className="hidden md:inline">
          <span className="text-muted">Customize: </span>
          {widgetName}
        </span>
      </h1>

      {canEdit ? (
        <>
          <SegmentedRadioGroup<EditorMode>
            ariaLabel="Editor mode"
            value={mode}
            compact
            className="hidden md:inline-flex md:h-8 md:text-caption"
            options={[
              { value: 'design', label: 'Design' },
              { value: 'code', label: <>{'</>'} Code</> },
            ]}
            onChange={onModeChange}
          />
          <button
            type="button"
            className="
              inline-flex h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border
              border-border bg-surface px-2 text-micro font-semibold text-foreground
              transition-feedback
              focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
              md:hidden
            "
            aria-label={
              mode === 'design'
                ? 'Design mode active, switch to Code mode'
                : 'Code mode active, switch to Design mode'
            }
            onClick={() => onModeChange(mode === 'design' ? 'code' : 'design')}
          >
            {mode === 'design' ? (
              <>
                <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                <span>Design</span>
              </>
            ) : (
              <>
                <span>Code</span>
                <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
              </>
            )}
          </button>
        </>
      ) : null}

      {dirty ? (
        <>
          <span
            className="
              hidden shrink-0 items-center gap-1.5 rounded-full border border-warning bg-surface
              px-2.5 py-1 text-micro font-semibold text-warning
              sm:inline-flex
            "
            title="You have unsaved changes"
          >
            <span className="size-1.5 rounded-full bg-warning" aria-hidden="true" />
            Unsaved changes
          </span>
          <span
            className="inline-flex size-2 shrink-0 rounded-full bg-warning sm:hidden"
            title="Unsaved changes"
            aria-label="Unsaved changes"
          />
        </>
      ) : null}

      {canEdit ? (
        <>
          {active && (
            <span className="hidden shrink-0 text-micro text-muted xl:inline">
              Applies to your live embed immediately
            </span>
          )}
          <Button
            variant="secondary"
            className={cn(
              compactButtonClasses,
              'hidden text-muted hover:text-danger md:inline-flex',
            )}
            disabled={saving || !dirty}
            onClick={onDiscard}
          >
            <DiscardIcon className="size-3.5" />
            Discard
          </Button>
          <Button
            className={cn(compactButtonClasses, 'max-md:px-2.5')}
            disabled={saving || !dirty}
            onClick={onSave}
          >
            <SaveIcon className="size-3.5" />
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </>
      ) : (
        <span
          className="
            shrink-0 rounded-full border border-border bg-surface px-2.5 py-1 text-micro
            font-semibold text-muted
          "
        >
          Read-only
        </span>
      )}
      <button
        type="button"
        popoverTarget={optionsId}
        aria-label={canEdit ? 'More designer actions' : 'Preview options'}
        className="
          inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-control
          border border-border bg-canvas text-micro leading-none text-foreground transition-feedback
          hover:bg-surface
          focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
          md:size-8 md:text-body
        "
      >
        <span aria-hidden="true">⋮</span>
      </button>
      <div
        id={optionsId}
        popover="auto"
        role="group"
        aria-label="Designer options"
        className="
          fixed inset-auto top-9 right-2 m-0 w-64 overflow-y-auto overscroll-contain rounded-control
          border border-border bg-canvas p-1 text-caption text-foreground shadow-card
          md:top-15 md:right-4
        "
        style={{ maxHeight: `calc(${availableHeight} - 4rem)` }}
      >
        <div className="grid gap-2 border-b border-border px-3 py-2">
          <label className="grid gap-1 font-semibold">
            Device width
            <Select
              value={viewport}
              onChange={(event) => onViewportChange(event.target.value as PreviewViewport)}
            >
              <option value="desktop">Desktop ({PREVIEW_WIDTHS.desktop}px)</option>
              <option value="tablet">Tablet ({PREVIEW_WIDTHS.tablet}px)</option>
              <option value="mobile">Mobile ({PREVIEW_WIDTHS.mobile}px)</option>
            </Select>
          </label>
          <label className="grid gap-1 font-semibold">
            Page background
            <Select
              value={preferences.context}
              onChange={(event) => preferences.setContext(event.target.value as PreviewPageContext)}
            >
              <option value="light">Light page</option>
              <option value="dark">Dark page</option>
              <option value="checkerboard">Checkerboard</option>
              <option value="custom">Custom color</option>
            </Select>
          </label>
          {preferences.context === 'custom' && (
            <label className="flex items-center gap-2 font-semibold">
              Custom page background color
              <input
                type="color"
                className="
                  size-7 cursor-pointer rounded-control border border-border bg-canvas p-0.5
                "
                value={preferences.customColor}
                onChange={(event) => preferences.setCustomColor(event.target.value)}
              />
            </label>
          )}
        </div>
        <button
          type="button"
          className={itemClassName}
          popoverTarget={optionsId}
          popoverTargetAction="hide"
          onClick={onReloadPreview}
        >
          Reload preview
        </button>
        {canEdit && (
          <>
            <button
              type="button"
              className={itemClassName}
              popoverTarget={optionsId}
              popoverTargetAction="hide"
              onClick={onTogglePreviewWithoutCustomCss}
            >
              {previewWithoutCustomCss ? 'Preview with custom CSS' : 'Preview without custom CSS'}
            </button>
            <button
              type="button"
              className={itemClassName}
              popoverTarget={optionsId}
              popoverTargetAction="hide"
              disabled={saving || dirty}
              onClick={onDownloadPreview}
            >
              Download local preview
            </button>
            <button
              type="button"
              className={itemClassName}
              popoverTarget={optionsId}
              popoverTargetAction="hide"
              disabled={saving || dirty}
              onClick={onImportPreview}
            >
              Import CSS changes for review
            </button>
            <button
              type="button"
              className={cn(dropdownMenuItemVariants({ tone: 'danger' }), 'md:hidden')}
              popoverTarget={optionsId}
              popoverTargetAction="hide"
              disabled={saving || !dirty}
              onClick={onDiscard}
            >
              Discard changes
            </button>
          </>
        )}
      </div>
    </header>
  );
}
