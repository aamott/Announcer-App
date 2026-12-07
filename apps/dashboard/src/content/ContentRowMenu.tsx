/**
 * Per-row kebab menu for the cross-widget Content hub
 * (`plan:overview-content-refresh`). Actions are role-aware per row: Edit and
 * Delete appear only when the viewer's role on THAT row's widget grants them
 * (hide-never-disable; RLS remains the real guard). Delete closes the menu and
 * arms the hub's confirm dialog rather than destroying content on a stray tap.
 */
import { DropdownMenu, DropdownMenuDivider, DropdownMenuItem } from '@announceit/ui';
import type { ContentRow } from './contentRows.js';

export interface ContentRowMenuProps {
  readonly row: ContentRow;
  readonly busy: boolean;
  readonly onEdit: (row: ContentRow) => void;
  /** Arms the hub-level delete confirmation for this row. */
  readonly onRequestDelete: (row: ContentRow) => void;
  readonly className?: string | undefined;
}

export function ContentRowMenu({
  row,
  busy,
  onEdit,
  onRequestDelete,
  className,
}: ContentRowMenuProps) {
  if (!row.canEdit && !row.canDelete) return null;
  return (
    <DropdownMenu
      label={`Actions for ${row.announcement.title}`}
      triggerClassName="size-8 border-0 bg-transparent text-muted"
      className={className}
    >
      {(close) => (
        <>
          {row.canEdit ? (
            <DropdownMenuItem
              disabled={busy}
              onClick={() => {
                close();
                onEdit(row);
              }}
            >
              Edit
            </DropdownMenuItem>
          ) : null}
          {row.canEdit && row.canDelete ? <DropdownMenuDivider /> : null}
          {row.canDelete ? (
            <DropdownMenuItem
              danger
              disabled={busy}
              onClick={() => {
                close();
                onRequestDelete(row);
              }}
            >
              Delete…
            </DropdownMenuItem>
          ) : null}
        </>
      )}
    </DropdownMenu>
  );
}
