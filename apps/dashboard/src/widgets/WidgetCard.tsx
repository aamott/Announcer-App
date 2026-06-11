/**
 * A single widget card in the Widgets grid (WP-07).
 *
 * Presentational: it receives the widget plus action callbacks and renders
 * quick links into every detail section (Content, Design, Analytics, Sharing,
 * Settings) so the long-term multi-section IA is preserved. Mutating actions
 * (Clone, Delete) are role-gated via {@link PermissionGate}; gating is UX only —
 * RLS remains the real guard.
 */
import { Link } from 'react-router-dom';
import type { Widget } from '@announceit/types';
import { Button } from '@announceit/ui';
import { WIDGET_TABS } from '../routing/navigation.js';
import { PermissionGate } from '../auth/PermissionGate.js';
import { ConfirmButton } from '../components/ConfirmButton.js';
import styles from './WidgetCard.module.css';

export interface WidgetCardProps {
  readonly widget: Widget;
  readonly onClone: (widget: Widget) => void;
  readonly onDelete: (widget: Widget) => void;
  readonly busy?: boolean;
}

export function WidgetCard({ widget, onClone, onDelete, busy = false }: WidgetCardProps) {
  const base = `/widgets/${widget.id}`;
  return (
    <article className={styles.card} aria-label={widget.name}>
      <div className={styles.head}>
        <h2 className={styles.name}>
          <Link to={`${base}/content`} className={styles.nameLink}>
            {widget.name}
          </Link>
        </h2>
        <span className={styles.type}>{widget.type}</span>
      </div>

      <nav className={styles.sections} aria-label={`${widget.name} sections`}>
        {WIDGET_TABS.map((tab) => (
          <Link key={tab.segment} to={`${base}/${tab.segment}`} className={styles.section}>
            {tab.label}
          </Link>
        ))}
      </nav>

      <div className={styles.actions}>
        <Link to={`${base}/content`} className={styles.openLink}>
          <Button variant="secondary">Open</Button>
        </Link>
        <PermissionGate capability="widget.clone">
          <Button variant="secondary" disabled={busy} onClick={() => onClone(widget)}>
            Clone
          </Button>
        </PermissionGate>
        <PermissionGate capability="widget.delete">
          <ConfirmButton
            label="Delete"
            question={`Delete "${widget.name}"? This permanently removes the widget and its announcements.`}
            confirmLabel="Delete widget"
            disabled={busy}
            onConfirm={() => onDelete(widget)}
          />
        </PermissionGate>
      </div>
    </article>
  );
}
