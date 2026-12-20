/**
 * Per-row kebab menu for the widgets list (`plan:widgets-table`), shared by
 * the desktop table rows and the mobile row-cards so both presentations offer
 * identical actions.
 *
 * Canonical navigation actions — Customize, Settings, Share — plus Finish
 * setup first when the widget is setup-incomplete. The pre-existing overflow
 * operations (Copy embed code, Clone, Archive/Restore, Delete) are preserved
 * with their existing role gating. Gating hides, never disables, and remains
 * advisory: RLS and the API worker are the real authorization boundary.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Widget, WidgetLifecycleAction } from '@announceit/types';
import { can } from '@announceit/permissions';
import type { Role } from '@announceit/types';
import {
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuDivider,
  DropdownMenuItem,
  dropdownMenuItemVariants,
} from '@announceit/ui';
import { useCopyEmbed } from './useCopyEmbed.js';
import { deleteWidgetQuestion } from './lifecycleCopy.js';
import type { WidgetRow } from './widgetListModel.js';

export interface WidgetRowMenuProps {
  readonly row: WidgetRow;
  /** The viewer's server-resolved role on this widget; `null` fails closed. */
  readonly role: Role | null;
  readonly busy: boolean;
  readonly onClone: (widget: Widget) => void;
  readonly onDelete: (widget: Widget) => void;
  readonly onLifecycle: (widget: Widget, action: WidgetLifecycleAction) => void;
  /** Extra class on the positioning wrapper (cards position it absolutely). */
  readonly className?: string | undefined;
}

export function WidgetRowMenu({
  row,
  role,
  busy,
  onClone,
  onDelete,
  onLifecycle,
  className,
}: WidgetRowMenuProps) {
  const { widget, setupIncomplete } = row;
  const base = `/widgets/${widget.id}`;
  const { copied, copy } = useCopyEmbed(widget.id);
  const [deleteOpen, setDeleteOpen] = useState(false);

  // Advisory client gating: hidden while the role is unresolved (fail closed).
  const allowed = (capability: Parameters<typeof can>[1]) => role !== null && can(role, capability);

  return (
    <>
      <DropdownMenu label={`Actions for ${widget.name}`} className={className}>
        {(close) => (
          <>
            {setupIncomplete && role === 'owner' ? (
              <>
                <Link
                  role="menuitem"
                  tabIndex={-1}
                  className={dropdownMenuItemVariants()}
                  to={`${base}/setup`}
                  onClick={close}
                >
                  <span className="text-primary">Finish setup</span>
                </Link>
                <DropdownMenuDivider />
              </>
            ) : null}

            {allowed('announcement.create') ? (
              <Link
                role="menuitem"
                tabIndex={-1}
                className={dropdownMenuItemVariants()}
                to={`/content?create=1&widget=${widget.id}`}
                onClick={close}
              >
                New announcement
              </Link>
            ) : null}

            {allowed('widget.design.edit') ? (
              <Link
                role="menuitem"
                tabIndex={-1}
                className={dropdownMenuItemVariants()}
                to={`${base}/design`}
                onClick={close}
              >
                Customize
              </Link>
            ) : null}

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
              to={`${base}?share=1`}
              onClick={close}
            >
              Share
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

            {allowed('widget.clone') || allowed('widget.delete') ? <DropdownMenuDivider /> : null}

            {allowed('widget.clone') ? (
              <DropdownMenuItem
                disabled={busy}
                onClick={() => {
                  close();
                  onClone(widget);
                }}
              >
                Clone
              </DropdownMenuItem>
            ) : null}

            {allowed('widget.delete') ? (
              <>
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
                <DropdownMenuItem
                  danger
                  disabled={busy}
                  onClick={() => {
                    close();
                    setDeleteOpen(true);
                  }}
                >
                  Delete
                </DropdownMenuItem>
              </>
            ) : null}
          </>
        )}
      </DropdownMenu>

      {/* Modal confirmation keeps the destructive step keyboard/AT-accessible;
          an inline confirmation inside role="menu" is not a valid menu item. */}
      <ConfirmDialog
        open={deleteOpen}
        title="Delete widget"
        description={deleteWidgetQuestion(widget.name)}
        confirmLabel="Delete widget"
        destructive
        loading={busy}
        onConfirm={() => {
          setDeleteOpen(false);
          onDelete(widget);
        }}
        onCancel={() => setDeleteOpen(false)}
      />
    </>
  );
}
