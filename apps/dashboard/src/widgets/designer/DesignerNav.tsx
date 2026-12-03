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
import { cn } from '@announceit/ui';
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
import styles from './DesignerNav.module.css';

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
      {/* Filler icons lead the control row (per spec). */}
      <div className={styles.fillers} aria-hidden="true">
        <span className={styles.filler}>
          <GridIcon />
        </span>
        <span className={styles.filler}>
          <SparkleIcon />
        </span>
      </div>

      <div className={styles.group} role="group" aria-label="Preview viewport">
        {VIEWPORTS.map((v) => (
          <button
            key={v.id}
            type="button"
            className={styles.iconButton}
            aria-label={`${v.label} preview`}
            aria-pressed={viewport === v.id}
            disabled={saving}
            onClick={() => onViewportChange(v.id)}
          >
            <ViewportIcon viewport={v.id} />
          </button>
        ))}
      </div>

      <span className={styles.divider} aria-hidden="true" />

      <div className={styles.group} role="group" aria-label="Editor mode">
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Design editor"
          aria-pressed={mode === 'design'}
          disabled={saving}
          onClick={() => onModeChange('design')}
        >
          <DesignIcon />
        </button>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Code editor"
          aria-pressed={mode === 'code'}
          disabled={saving}
          onClick={() => onModeChange('code')}
        >
          <CodeIcon />
        </button>
      </div>

      <span className={styles.spacer} />

      <div className={styles.group} role="group" aria-label="Save and discard">
        <button
          type="button"
          className={cn(styles.iconButton, styles.discard)}
          aria-label="Discard changes"
          disabled={saving || !dirty}
          onClick={onDiscard}
        >
          <DiscardIcon />
        </button>
        <button
          type="button"
          className={cn(styles.iconButton, styles.save)}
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
      <label className={styles.selectField}>
        <span className={styles.selectIcon} aria-hidden="true">
          <ViewportIcon viewport={viewport} />
        </span>
        <span className={styles.srOnly}>Preview viewport</span>
        <select
          className={styles.select}
          value={viewport}
          disabled={saving}
          onChange={(e) => onViewportChange(e.target.value as PreviewViewport)}
        >
          {VIEWPORTS.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </select>
      </label>

      <label className={styles.selectField}>
        <span className={styles.selectIcon} aria-hidden="true">
          {mode === 'code' ? <CodeIcon /> : <DesignIcon />}
        </span>
        <span className={styles.srOnly}>Editor mode</span>
        <select
          className={styles.select}
          value={mode}
          disabled={saving}
          onChange={(e) => onModeChange(e.target.value as EditorMode)}
        >
          <option value="design">Design</option>
          <option value="code">Code</option>
        </select>
      </label>

      <span className={styles.spacer} />

      <div className={styles.menuWrap} ref={menuRef}>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="More actions"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          disabled={saving}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <KebabIcon />
        </button>
        {menuOpen ? (
          <div className={styles.menu} role="menu">
            <button
              type="button"
              role="menuitem"
              className={styles.menuItem}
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
              className={styles.menuItem}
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
    <div className={styles.nav} role="toolbar" aria-label="Designer controls">
      {isMobile ? <MobileControls {...props} /> : <DesktopControls {...props} />}
    </div>
  );
}
