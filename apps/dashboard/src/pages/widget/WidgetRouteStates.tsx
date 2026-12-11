/**
 * Shared widget-route boundary states. Management and settings both use the
 * same deliberate distinction: a definitive miss is calm unavailable copy,
 * while a transient fetch failure keeps a retry path. Keeping those branches
 * together prevents their copy/navigation contracts from drifting.
 */
import { Link } from 'react-router-dom';
import { Button, EmptyState, StatusMessage } from '@announceit/ui';
import { BackArrowIcon } from './widgetIcons.js';

export function WidgetUnavailableState() {
  return (
    <EmptyState
      title="Widget unavailable"
      description="This widget does not exist, has been deleted, or you no longer have access to it. Deleted widgets can only be restored by support."
      action={
        <Link to="/widgets">
          <Button variant="secondary">Back to widgets</Button>
        </Link>
      }
    />
  );
}

export function WidgetLoadErrorState({
  error,
  onRetry,
}: {
  readonly error: string;
  readonly onRetry: () => void;
}) {
  return (
    <section>
      <Link
        to="/widgets"
        className="
          inline-flex items-center gap-1.5 text-caption font-semibold text-muted
          hover:text-foreground
        "
      >
        <BackArrowIcon className="size-4" />
        Widgets
      </Link>
      <div className="mt-6 flex flex-col items-start gap-3">
        <StatusMessage tone="error">{error}</StatusMessage>
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </section>
  );
}
