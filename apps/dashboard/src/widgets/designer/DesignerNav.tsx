/**
 * Routed designer header: wayfinding, Design/Code mode, dirty state, and the
 * explicit labeled Save/Discard actions. Unlike the retired modal toolbar,
 * viewport/context controls live beside the preview itself and Save/Discard are
 * never icon-only. On phones Save remains visible while the rarer destructive
 * Discard action moves into a labeled overflow item — the mobile tradeoff
 * approved in plans/ui-overhaul/05-designer.md.
 */
import { Link } from 'react-router-dom';
import { Button, DropdownMenu, DropdownMenuItem, cn } from '@announceit/ui';
import { BackArrowIcon } from '../../pages/widget/widgetIcons.js';
import { SegmentedRadioGroup } from './SegmentedRadioGroup.js';
import { DiscardIcon, SaveIcon } from './icons.js';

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
}

const compactButtonClasses = 'gap-1.5 rounded-control px-3 py-1.5 text-caption';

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
}: DesignerNavProps) {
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
          flex shrink-0 items-center gap-1.5 rounded-control px-2 py-1.5 text-caption font-semibold
          text-muted transition-feedback
          hover:text-foreground
          focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
        "
        aria-label={`Back to ${widgetName}`}
      >
        <BackArrowIcon className="size-4" />
        <span className="hidden max-w-48 truncate sm:inline">{widgetName}</span>
      </Link>
      <span className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
      <h1 className="m-0 min-w-0 flex-1 truncate text-body font-semibold text-foreground">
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
            className="hidden md:inline-flex"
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
          <div>
            <DropdownMenu
              label="More designer actions"
              triggerClassName="max-md:size-7 max-md:text-body"
            >
              {(close) => (
                <>
                  <DropdownMenuItem
                    disabled={saving || dirty}
                    onClick={() => {
                      close();
                      onDownloadPreview();
                    }}
                  >
                    Download local preview
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={saving || dirty}
                    onClick={() => {
                      close();
                      onImportPreview();
                    }}
                  >
                    Import CSS changes for review
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => {
                      close();
                      onTogglePreviewWithoutCustomCss();
                    }}
                  >
                    {previewWithoutCustomCss
                      ? 'Preview with custom CSS'
                      : 'Preview without custom CSS'}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    danger
                    disabled={saving || !dirty}
                    onClick={() => {
                      close();
                      onDiscard();
                    }}
                  >
                    Discard changes
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenu>
          </div>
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
    </header>
  );
}
