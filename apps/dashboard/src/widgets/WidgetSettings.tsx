/**
 * Presentational widget Settings panel (WP-07): rename, embed-code access, and
 * destructive delete. Role gating is applied here for UX; RLS is the real guard.
 *
 * Orchestration (loading the widget, calling the data layer, navigating after
 * delete) lives in `SettingsTab`; this component is pure props + callbacks so it
 * is trivially testable.
 */
import { useState } from 'react';
import { cva } from 'class-variance-authority';
import type { Widget, WidgetLifecycleAction } from '@announceit/types';
import { cn, Badge, Button, Input, StatusMessage, cardVariants } from '@announceit/ui';
import { PermissionGate, useCan } from '../auth/PermissionGate.js';
import { ConfirmButton } from '../components/ConfirmButton.js';
import { EmbedCode } from './EmbedCode.js';
import {
  deleteWidgetQuestion,
  lifecycleStatusBadgeTone,
  lifecycleStatusDescription,
} from './lifecycleCopy.js';

/** Shared vertical card layout for the settings sections; `danger` marks the destructive zone. */
const sectionCardVariants = cva(cn(cardVariants(), 'flex flex-col gap-3'), {
  variants: {
    tone: {
      default: '',
      danger: 'border-danger',
    },
  },
  defaultVariants: {
    tone: 'default',
  },
});

export interface WidgetSettingsProps {
  readonly widget: Widget;
  readonly onRename: (name: string) => void;
  readonly onDelete: () => void;
  /** Owner-only lifecycle transitions (publish/unpublish/archive/restore). */
  readonly onLifecycle: (action: WidgetLifecycleAction) => void;
  readonly busy?: boolean;
  readonly error?: string | null;
  readonly notice?: string | null;
}

/** Lifecycle actions offered per current status, in display order. */
function lifecycleActions(status: Widget['status']): readonly {
  action: WidgetLifecycleAction;
  label: string;
}[] {
  switch (status) {
    case 'active':
      return [
        { action: 'draft', label: 'Unpublish to draft' },
        { action: 'archive', label: 'Archive' },
      ];
    case 'draft':
      return [
        { action: 'activate', label: 'Publish widget' },
        { action: 'archive', label: 'Archive' },
      ];
    case 'archived':
    default:
      return [{ action: 'activate', label: 'Restore to active' }];
  }
}

export function WidgetSettings({
  widget,
  onRename,
  onDelete,
  onLifecycle,
  busy = false,
  error,
  notice,
}: WidgetSettingsProps) {
  const [name, setName] = useState(widget.name);
  const canEdit = useCan('widget.config.edit');
  const trimmed = name.trim();
  const unchanged = trimmed === widget.name;

  return (
    <div className="grid gap-4">
      {notice ? <StatusMessage tone="success">{notice}</StatusMessage> : null}
      {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}

      <section className={sectionCardVariants()} aria-label="Widget name">
        <h2 className="text-title">Widget name</h2>
        <div className="flex flex-col gap-2">
          <label htmlFor="settings-name">Name</label>
          <Input
            id="settings-name"
            type="text"
            value={name}
            disabled={!canEdit || busy}
            onChange={(e) => setName(e.target.value)}
          />
          {!canEdit ? (
            <span className="text-caption text-muted">
              Your role can view but not rename this widget.
            </span>
          ) : null}
        </div>
        <PermissionGate capability="widget.config.edit">
          <div>
            <Button
              disabled={busy || trimmed.length === 0 || unchanged}
              onClick={() => onRename(trimmed)}
            >
              {busy ? 'Saving…' : 'Save name'}
            </Button>
          </div>
        </PermissionGate>
      </section>

      <section className={sectionCardVariants()} aria-label="Widget embed code">
        <h2 className="text-title">Embed code</h2>
        <EmbedCode widgetId={widget.id} />
      </section>

      <PermissionGate capability="widget.delete">
        <section className={sectionCardVariants()} aria-label="Widget lifecycle">
          <h2 className="text-title">Lifecycle</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={lifecycleStatusBadgeTone(widget.status)} className="capitalize">
              {widget.status}
            </Badge>
            <span className="text-caption text-muted">
              {lifecycleStatusDescription(widget.status)}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {lifecycleActions(widget.status).map(({ action, label }) => (
              <Button
                key={action}
                variant={action === 'activate' ? 'primary' : 'secondary'}
                disabled={busy}
                onClick={() => onLifecycle(action)}
              >
                {label}
              </Button>
            ))}
          </div>
        </section>
      </PermissionGate>

      <PermissionGate capability="widget.delete">
        <section className={sectionCardVariants({ tone: 'danger' })} aria-label="Danger zone">
          <h2 className="text-title">Danger zone</h2>
          <p className="text-caption text-muted">
            Deleting a widget stops it from rendering on embedded sites and hides it from your
            dashboard. Its content, usage, and billing history are preserved, but restoring a
            deleted widget requires help from support.
          </p>
          <ConfirmButton
            label="Delete widget"
            question={deleteWidgetQuestion(widget.name)}
            confirmLabel="Delete widget"
            disabled={busy}
            onConfirm={onDelete}
          />
        </section>
      </PermissionGate>
    </div>
  );
}
