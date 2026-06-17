/**
 * A single widget card in the Widgets grid (WP-07, UI-B).
 *
 * Action model (PHASE_1_UI_IMPLEMENTATION_BRIEF.md): two visible primary
 * actions — `Publish` (routes to the widget Content tab where content is
 * published) and `Design` (routes to the Design tab) — plus a kebab menu that
 * holds the secondary/destructive actions (Clone, Copy embed code, Settings,
 * Delete). Mutating actions (Clone, Delete) are role-gated via
 * {@link PermissionGate}; gating is UX only — RLS remains the real guard.
 *
 * Generic across widget types and long-name safe (names wrap; the kebab and
 * primary actions stay reachable). Copy-embed runs locally; no per-card API
 * fan-out happens during render.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Widget } from '@announceit/types';
import { Button } from '@announceit/ui';
import { PermissionGate } from '../auth/PermissionGate.js';
import { ConfirmButton } from '../components/ConfirmButton.js';
import {
  KebabMenu,
  MenuItemButton,
  MenuItemLink,
  MenuDivider,
} from '../components/KebabMenu.js';
import { buildEmbedSnippet } from './embed.js';
import styles from './WidgetCard.module.css';

export interface WidgetCardProps {
  readonly widget: Widget;
  readonly onClone: (widget: Widget) => void;
  readonly onDelete: (widget: Widget) => void;
  readonly busy?: boolean;
}

export function WidgetCard({ widget, onClone, onDelete, busy = false }: WidgetCardProps) {
  const base = `/widgets/${widget.id}`;
  const [copied, setCopied] = useState(false);

  async function copyEmbed(): Promise<void> {
    const snippet = buildEmbedSnippet(widget.id);
    try {
      await navigator.clipboard?.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable (e.g. insecure context); fail quietly — the
      // Settings tab exposes the full, selectable embed snippet as a fallback.
      setCopied(false);
    }
  }

  return (
    <article className={styles.card} aria-label={widget.name}>
      <div className={styles.head}>
        <h2 className={styles.name}>
          <Link to={base} className={styles.nameLink}>
            {widget.name}
          </Link>
        </h2>
        <span className={styles.type}>{widget.type}</span>
      </div>

      <div className={styles.actions}>
        <Link to={`${base}/content`} className={styles.actionLink}>
          <Button>Publish</Button>
        </Link>
        <Link to={`${base}/design`} className={styles.actionLink}>
          <Button variant="secondary">Design</Button>
        </Link>

        <KebabMenu label={`Actions for ${widget.name}`} className={styles.kebab}>
          {(close) => (
            <>
              <PermissionGate capability="widget.clone">
                <MenuItemButton
                  disabled={busy}
                  onClick={() => {
                    close();
                    onClone(widget);
                  }}
                >
                  Clone
                </MenuItemButton>
              </PermissionGate>

              <MenuItemButton
                onClick={() => {
                  void copyEmbed();
                  close();
                }}
              >
                {copied ? 'Copied!' : 'Copy embed code'}
              </MenuItemButton>

              <MenuItemLink to={`${base}/settings`} onSelect={close}>
                Settings
              </MenuItemLink>

              <PermissionGate capability="widget.delete">
                <MenuDivider />
                <ConfirmButton
                  label="Delete"
                  question={`Delete "${widget.name}"? This permanently removes the widget and its announcements.`}
                  confirmLabel="Delete widget"
                  disabled={busy}
                  onConfirm={() => onDelete(widget)}
                />
              </PermissionGate>
            </>
          )}
        </KebabMenu>
      </div>
    </article>
  );
}
