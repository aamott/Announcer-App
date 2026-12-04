/**
 * Designer navigation pane (WP-16) — the control strip described by the owner's
 * spec. Two layouts share one set of callbacks:
 *
 *   - Desktop: inline row of SQUARE icon controls. Two decorative "filler" icons
 *     lead, then the view selector (Desktop/Tablet/Mobile), the Design/Code
 *     switch, and Save + Discard.
 *   - Mobile: the view selector and Design/Code switch collapse to dropdowns
 *     (the trigger shows the current item's icon), and Save/Discard move into a
 *     kebab menu — maximising room for the preview and editor.
 *
 * The mobile/desktop split is chosen with a media query so only one accessible
 * control exists per action (no duplicate-name ambiguity).
 */
import { cva } from 'class-variance-authority';
import { Select } from '@announceit/ui';
import { useEffect, useRef, useState } from 'react';
import type { PreviewViewport } from './preview.js';
import { useMediaQuery } from './useMediaQuery.js';
import {
  CodeIcon,
  DesignIcon,
  DesktopIcon,
  DiscardIcon,
  GridIcon,
  KebabIcon,
  MobileIcon,
  SaveIcon,
  SparkleIcon,
  TabletIcon,
} from './icons.js';

/** Which editor is active in the bottom pane. */
export type EditorMode = 'design' | 'code';

export interface DesignerNavProps {
  readonly viewport: PreviewViewport;
  readonly onViewportChange: (viewport: PreviewViewport) => void;
  readonly mode: EditorMode;
  readonly onModeChange: (mode: EditorMode) => void;
  readonly onSave: () => void;
  readonly onDiscard: () => void;
  /** Whether there are unsaved changes (enables Save, styles Discard). */
  readonly dirty: boolean;
  /** Whether a save is in flight (disables the controls). */
  readonly saving: boolean;
  /** Whether the draft is valid to persist (e.g. non-empty name). */
  readonly canSave: boolean;
}

const VIEWPORTS: ReadonlyArray<{ id: PreviewViewport; label: string }> = [
  { id: 'desktop', label: 'Desktop' },
  { id: 'tablet', label: 'Tablet' },
  { id: 'mobile', label: 'Mobile' },
];

/**
 * Square icon button — fixed equal width/height so every control is square.
 * `pressed` is explicit React state (toggles); `tone` paints the enabled icon
 * for the save/discard actions.
 */
const iconButtonVariants = cva(
  `
    inline-flex size-8 cursor-pointer items-center justify-center rounded-control border
    border-transparent text-muted
    focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary
    enabled:hover:bg-canvas enabled:hover:text-foreground
    disabled:cursor-not-allowed disabled:opacity-45
  `,
  {
    variants: {
      pressed: {
        true: 'border-border bg-canvas text-primary',
        false: '',
      },
      tone: {
        default: '',
        save: 'enabled:text-primary',
        discard: 'enabled:text-danger',
      },
    },
    defaultVariants: {
      pressed: false,
      tone: 'default',
    },
  },
);

/** Dropdown menu item in the mobile kebab menu. */
const menuItemClasses = `
  block w-full cursor-pointer rounded-control px-3 py-2 text-left text-caption
  text-foreground
  enabled:hover:bg-surface
  disabled:cursor-not-allowed disabled:opacity-45
`;

function ViewportIcon({ viewport }: { viewport: PreviewViewport }) {
  if (viewport === 'tablet') return <TabletIcon />;
  if (viewport === 'mobile') return <MobileIcon />;
  return <DesktopIcon />;
}

/** Inline square-icon controls for the desktop layout. */
function DesktopControls(props: DesignerNavProps) {
  const {
    viewport,
    onViewportChange,
    mode,
    onModeChange,
    onSave,
    onDiscard,
    dirty,
    saving,
    canSave,
  } = props;

  return (
    <>
      {/* Filler icons lead the control row (per spec); muted, non-interactive squares. */}
      <div className="flex items-center gap-1" aria-hidden="true">
        <span className="inline-flex size-8 items-center justify-center rounded-control text-border">
          <GridIcon />
        </span>
        <span className="inline-flex size-8 items-center justify-center rounded-control text-border">
          <SparkleIcon />
        </span>
      </div>

      <div className="flex items-center gap-1" role="group" aria-label="Preview viewport">
        {VIEWPORTS.map((v) => (
          <button
            key={v.id}
            type="button"
            className={iconButtonVariants({ pressed: viewport === v.id })}
            aria-label={`${v.label} preview`}
            aria-pressed={viewport === v.id}
            disabled={saving}
            onClick={() => onViewportChange(v.id)}
          >
            <ViewportIcon viewport={v.id} />
          </button>
        ))}
      </div>

      <span className="my-1.5 w-px self-stretch bg-border" aria-hidden="true" />

      <div className="flex items-center gap-1" role="group" aria-label="Editor mode">
        <button
          type="button"
          className={iconButtonVariants({ pressed: mode === 'design' })}
          aria-label="Design editor"
          aria-pressed={mode === 'design'}
          disabled={saving}
          onClick={() => onModeChange('design')}
        >
          <DesignIcon />
        </button>
        <button
          type="button"
          className={iconButtonVariants({ pressed: mode === 'code' })}
          aria-label="Code editor"
          aria-pressed={mode === 'code'}
          disabled={saving}
          onClick={() => onModeChange('code')}
        >
          <CodeIcon />
        </button>
      </div>

      <span className="flex-1" />

      <div className="flex items-center gap-1" role="group" aria-label="Save and discard">
        <button
          type="button"
          className={iconButtonVariants({ tone: 'discard' })}
          aria-label="Discard changes"
          disabled={saving || !dirty}
          onClick={onDiscard}
        >
          <DiscardIcon />
        </button>
        <button
          type="button"
          className={iconButtonVariants({ tone: 'save' })}
          aria-label="Save design"
          disabled={saving || !dirty || !canSave}
          onClick={onSave}
        >
          <SaveIcon />
        </button>
      </div>
    </>
  );
}

/** Dropdowns + kebab menu for the compact mobile layout. */
function MobileControls(props: DesignerNavProps) {
  const {
    viewport,
    onViewportChange,
    mode,
    onModeChange,
    onSave,
    onDiscard,
    dirty,
    saving,
    canSave,
  } = props;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close the kebab menu on outside click / Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (event: MouseEvent): void => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  return (
    <>
      <label className="relative inline-flex items-center">
        <span
          className="pointer-events-none absolute left-2 inline-flex text-muted"
          aria-hidden="true"
        >
          <ViewportIcon viewport={viewport} />
        </span>
        <span className="sr-only">Preview viewport</span>
        <Select
          className="w-auto appearance-none pl-8"
          value={viewport}
          disabled={saving}
          onChange={(e) => onViewportChange(e.target.value as PreviewViewport)}
        >
          {VIEWPORTS.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </Select>
      </label>

      <label className="relative inline-flex items-center">
        <span
          className="pointer-events-none absolute left-2 inline-flex text-muted"
          aria-hidden="true"
        >
          {mode === 'code' ? <CodeIcon /> : <DesignIcon />}
        </span>
        <span className="sr-only">Editor mode</span>
        <Select
          className="w-auto appearance-none pl-8"
          value={mode}
          disabled={saving}
          onChange={(e) => onModeChange(e.target.value as EditorMode)}
        >
          <option value="design">Design</option>
          <option value="code">Code</option>
        </Select>
      </label>

      <span className="flex-1" />

      <div className="relative" ref={menuRef}>
        <button
          type="button"
          className={iconButtonVariants()}
          aria-label="More actions"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          disabled={saving}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <KebabIcon />
        </button>
        {menuOpen ? (
          <div
            className="
              absolute top-full right-0 z-10 mt-1 min-w-40 rounded-control border border-border
              bg-canvas p-1 shadow-card
            "
            role="menu"
          >
            <button
              type="button"
              role="menuitem"
              className={menuItemClasses}
              disabled={!dirty || !canSave}
              onClick={() => {
                setMenuOpen(false);
                onSave();
              }}
            >
              Save design
            </button>
            <button
              type="button"
              role="menuitem"
              className={menuItemClasses}
              disabled={!dirty}
              onClick={() => {
                setMenuOpen(false);
                onDiscard();
              }}
            >
              Discard changes
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
}

/** The Designer's top control strip; swaps layout by viewport width. */
export function DesignerNav(props: DesignerNavProps) {
  const isMobile = useMediaQuery('(max-width: 640px)');
  return (
    <div
      className="flex min-h-12 items-center gap-2 border-b border-border bg-surface px-3 py-2"
      role="toolbar"
      aria-label="Designer controls"
    >
      {isMobile ? <MobileControls {...props} /> : <DesktopControls {...props} />}
    </div>
  );
}
