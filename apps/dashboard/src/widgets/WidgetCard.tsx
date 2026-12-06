/**
 * A single widget card in the Widgets grid (WP-07, UI-B).
 *
 * Action model (plans/phase-1-ui-widgets.md): two visible primary
 * actions — `Publish` (routes to the widget Content tab where content is
 * published) and `Design` (routes to the Design tab) — plus a kebab menu that
 * holds the secondary/destructive actions (Clone, Copy embed code, Sharing,
 * Settings, Delete). Mutating actions (Clone, Delete) are role-gated via
 * {@link PermissionGate}; gating is UX only — RLS remains the real guard.
 *
 * Generic across widget types and long-name safe (names wrap; the kebab and
 * primary actions stay reachable). Copy-embed runs locally; no per-card API
 * fan-out happens during render.
 */
import { Link } from 'react-router-dom';
import type { Widget, WidgetLifecycleAction } from '@announceit/types';
import {
  Badge,
  Button,
  cardVariants,
  cn,
  DropdownMenu,
  DropdownMenuDivider,
  DropdownMenuItem,
  dropdownMenuItemVariants,
} from '@announceit/ui';
import { PermissionGate } from '../auth/PermissionGate.js';
import { WidgetRoleProvider } from '../auth/WidgetRoleContext.js';
import { ConfirmButton } from '../components/ConfirmButton.js';
import { useCopyEmbed } from './useCopyEmbed.js';
import { lifecycleStatusBadgeTone, deleteWidgetQuestion } from './lifecycleCopy.js';

export interface WidgetCardProps {
  readonly widget: Widget;
  readonly onClone: (widget: Widget) => void;
  readonly onDelete: (widget: Widget) => void;
  /** Archive/restore transitions for non-deleted widgets. */
  readonly onLifecycle: (widget: Widget, action: WidgetLifecycleAction) => void;
  readonly busy?: boolean;
}

export function WidgetCard({
  widget,
  onClone,
  onDelete,
  onLifecycle,
  busy = false,
}: WidgetCardProps) {
  const base = `/widgets/${widget.id}`;
  const { copied, copy } = useCopyEmbed(widget.id);

  return (
    <WidgetRoleProvider widgetId={widget.id}>
      <article
        className={cn(cardVariants(), 'flex flex-col gap-3 shadow-card')}
        aria-label={widget.name}
      >
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-title wrap-anywhere">
            <Link to={base} className="text-foreground hover:text-primary">
              {widget.name}
            </Link>
          </h2>
          <span className="flex shrink-0 items-center gap-1">
            {widget.status !== 'active' ? (
              <Badge tone={lifecycleStatusBadgeTone(widget.status)} className="capitalize">
                {widget.status}
              </Badge>
            ) : null}
            <Badge className="shrink-0 capitalize">{widget.type}</Badge>
          </span>
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-2">
          <PermissionGate capability="announcement.create">
            <Link to={`${base}/content`}>
              <Button>Publish</Button>
            </Link>
          </PermissionGate>
          <PermissionGate capability="widget.design.edit">
            <Link to={`${base}/design`}>
              <Button variant="secondary">Design</Button>
            </Link>
          </PermissionGate>

          <DropdownMenu label={`Actions for ${widget.name}`} className="ml-auto">
            {(close) => (
              <>
                <PermissionGate capability="widget.clone">
                  <DropdownMenuItem
                    disabled={busy}
                    onClick={() => {
                      close();
                      onClone(widget);
                    }}
                  >
                    Clone
                  </DropdownMenuItem>
                </PermissionGate>

                <DropdownMenuItem
                  onClick={() => {
                    void copy();
                    close();
                  }}
                >
                  {copied ? 'Copied!' : 'Copy embed code'}
                </DropdownMenuItem>

                <Link
                  role="menuitem"
                  tabIndex={-1}
                  className={dropdownMenuItemVariants()}
                  to={`${base}/sharing`}
                  onClick={close}
                >
                  Sharing
                </Link>

                <Link
                  role="menuitem"
                  tabIndex={-1}
                  className={dropdownMenuItemVariants()}
                  to={`${base}/settings`}
                  onClick={close}
                >
                  Settings
                </Link>

                <PermissionGate capability="widget.delete">
                  {widget.status === 'archived' ? (
                    <DropdownMenuItem
                      disabled={busy}
                      onClick={() => {
                        close();
                        onLifecycle(widget, 'activate');
                      }}
                    >
                      Restore
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem
                      disabled={busy}
                      onClick={() => {
                        close();
                        onLifecycle(widget, 'archive');
                      }}
                    >
                      Archive
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuDivider />
                  <ConfirmButton
                    label="Delete"
                    question={deleteWidgetQuestion(widget.name)}
                    confirmLabel="Delete widget"
                    disabled={busy}
                    onConfirm={() => onDelete(widget)}
                  />
                </PermissionGate>
              </>
            )}
          </DropdownMenu>
        </div>
      </article>
    </WidgetRoleProvider>
  );
}
