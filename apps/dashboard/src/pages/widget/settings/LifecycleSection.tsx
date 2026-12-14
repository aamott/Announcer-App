/**
 * Lifecycle & danger section (plan:widget-settings-page) — OWNER ONLY. The
 * page renders this section only when the role holds `widget.delete`, so it
 * is absent from the DOM for editors, announcement managers, and viewers
 * (hide-never-disable; RLS and the API worker remain the real guard).
 *
 * Rows adapt to the widget's lifecycle status: an active widget offers
 * Unpublish + Archive, a draft offers Publish + Archive, and an archived
 * widget offers Restore. Delete copy states exactly what happens: embeds stop
 * rendering, content/usage/billing history is preserved, and restoration
 * requires support — never implied hard deletion.
 *
 * Presentational except for the transfer dialog's internal orchestration;
 * lifecycle and delete mutations flow through page-level callbacks.
 */
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Widget, WidgetLifecycleAction } from '@announceit/types';
import { Button, ConfirmDialog, StatusMessage, cn, cardVariants } from '@announceit/ui';
import { deleteWidgetQuestion } from '../../../widgets/lifecycleCopy.js';
import { TransferOwnershipDialog } from './TransferOwnershipDialog.js';

/** Compact row-action chrome per the mockup (smaller than the shared default button). */
const rowButtonClasses = 'px-3 py-1.5 text-micro w-fit shrink-0 rounded-control';

const rowClasses = cn(
  `
    flex flex-col gap-3 border-t border-border py-4
    first:border-t-0 first:pt-0
    sm:flex-row sm:items-center sm:justify-between
  `,
);

/** Danger rows use a danger-tinted divider per the mockup. */
const dangerRowClasses = cn(rowClasses, 'border-danger');

export interface LifecycleSectionProps {
  readonly widget: Widget;
  readonly busy: boolean;
  readonly error: string | null;
  readonly notice: string | null;
  readonly onLifecycle: (action: WidgetLifecycleAction) => void;
  readonly onDelete: () => void;
  /** Called after ownership transfer succeeds (the user is now an editor). */
  readonly onTransferred: () => void;
}

interface RowProps {
  readonly title: string;
  readonly copy: string;
  readonly danger?: boolean;
  readonly children: ReactNode;
}

/** One lifecycle row: consequence copy left, action right (stacked on phones). */
function Row({ title, copy, danger = false, children }: RowProps) {
  return (
    <div className={danger ? dangerRowClasses : rowClasses}>
      <div className="max-w-copy min-w-0">
        <p className="m-0 text-caption font-semibold text-foreground">{title}</p>
        <p className="m-0 mt-1 text-micro text-muted">{copy}</p>
      </div>
      {children}
    </div>
  );
}

export function LifecycleSection({
  widget,
  busy,
  error,
  notice,
  onLifecycle,
  onDelete,
  onTransferred,
}: LifecycleSectionProps) {
  const [transferOpen, setTransferOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <section className={cn(cardVariants(), 'shadow-card md:p-5')} aria-label="Lifecycle and danger">
      <h2 className="m-0 text-title font-semibold text-foreground">Lifecycle &amp; danger</h2>

      {notice ? (
        <div className="mt-3">
          <StatusMessage tone="success">{notice}</StatusMessage>
        </div>
      ) : null}
      {error ? (
        <div className="mt-3">
          <StatusMessage tone="error">{error}</StatusMessage>
        </div>
      ) : null}

      <div className="mt-4">
        {widget.status === 'active' ? (
          <Row
            title="Unpublish"
            copy="Takes the widget off your site but keeps every announcement, setting, and collaborator. Publish it again any time."
          >
            <Button
              variant="secondary"
              className={rowButtonClasses}
              disabled={busy}
              onClick={() => onLifecycle('draft')}
            >
              Unpublish
            </Button>
          </Row>
        ) : null}

        {widget.status === 'draft' ? (
          <Row
            title="Publish"
            copy="Makes the widget live on every site where the embed is installed. Unpublish again any time."
          >
            <Button
              variant="secondary"
              className={rowButtonClasses}
              disabled={busy}
              onClick={() => onLifecycle('activate')}
            >
              Publish
            </Button>
          </Row>
        ) : null}

        {widget.status === 'archived' ? (
          <Row
            title="Restore"
            copy="Brings the widget back onto embedded sites and into your active widgets list, with all content and settings intact."
          >
            <Button
              variant="secondary"
              className={rowButtonClasses}
              disabled={busy}
              onClick={() => onLifecycle('activate')}
            >
              Restore to active
            </Button>
          </Row>
        ) : null}

        {widget.status !== 'archived' ? (
          <Row
            title="Archive"
            copy="Stops the widget from rendering on embedded sites without deleting content or settings. It stays in your widgets list as Archived until you restore it."
          >
            <Button
              variant="secondary"
              className={rowButtonClasses}
              disabled={busy}
              onClick={() => onLifecycle('archive')}
            >
              Archive
            </Button>
          </Row>
        ) : null}

        <Row
          title="Transfer ownership"
          copy="Gives full control to an existing member after confirmation. You become “Can edit widget”; future usage billing moves to their account."
          danger
        >
          <Button
            variant="secondary"
            className={cn(rowButtonClasses, 'border-danger text-danger')}
            disabled={busy}
            onClick={() => setTransferOpen(true)}
          >
            Transfer ownership…
          </Button>
          <Link
            to={`/widgets/${widget.id}/ownership`}
            className="text-caption font-semibold text-primary"
          >
            Review requests
          </Link>
        </Row>

        <Row
          title="Delete"
          copy="Stops the embed and hides the widget immediately. Content history is preserved, but restoring a deleted widget requires support."
          danger
        >
          <Button
            variant="danger"
            className={rowButtonClasses}
            disabled={busy}
            onClick={() => setDeleteOpen(true)}
          >
            Delete widget…
          </Button>
        </Row>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete widget"
        description={deleteWidgetQuestion(widget.name)}
        confirmLabel="Delete widget"
        destructive
        loading={busy}
        onConfirm={() => {
          // Close immediately: success navigates to the widgets list, and a
          // failure surfaces loudly in the section feedback — never behind
          // the modal overlay.
          setDeleteOpen(false);
          onDelete();
        }}
        onCancel={() => setDeleteOpen(false)}
      />

      <TransferOwnershipDialog
        widgetId={widget.id}
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        onTransferred={() => {
          setTransferOpen(false);
          onTransferred();
        }}
      />
    </section>
  );
}
