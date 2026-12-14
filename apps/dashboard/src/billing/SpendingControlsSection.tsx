import type { BillingStatus } from '@announceit/types';
import { Button } from '@announceit/ui';
import { formatUsdCents } from '../format.js';
import { PAYG_CONTROLS_VISIBLE, SPENDING_CONTROLS_COPY } from './billingCopy.js';

export function SpendingControlsSection({
  status,
  canEdit,
  onEdit,
}: {
  readonly status: BillingStatus;
  readonly canEdit: boolean;
  readonly onEdit: () => void;
}) {
  if (!canEdit) {
    return (
      <section
        className="rounded-card border border-border bg-surface p-4 shadow-card md:p-5"
        aria-label={SPENDING_CONTROLS_COPY.sectionTitle}
      >
        <h2 className="m-0 text-title font-semibold text-foreground">
          {SPENDING_CONTROLS_COPY.sectionTitle}
        </h2>
        <p className="m-0 mt-3 text-caption text-muted">
          {status.tier === 'free'
            ? SPENDING_CONTROLS_COPY.capUnavailable('free')
            : 'Spending controls are available when your paid plan is active.'}
        </p>
      </section>
    );
  }

  return (
    <section
      className="rounded-card border border-border bg-surface p-4 shadow-card md:p-5"
      aria-label={SPENDING_CONTROLS_COPY.sectionTitle}
    >
      <h2 className="m-0 text-title font-semibold text-foreground">
        {SPENDING_CONTROLS_COPY.sectionTitle}
      </h2>
      <dl className="m-0 mt-3 flex flex-col gap-2.5 text-caption">
        {PAYG_CONTROLS_VISIBLE && status.paygAvailable ? (
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted">{SPENDING_CONTROLS_COPY.paygRowLabel}</dt>
            <dd className="m-0 font-semibold text-foreground">
              {status.paygEnabled ? SPENDING_CONTROLS_COPY.paygOn : SPENDING_CONTROLS_COPY.paygOff}
            </dd>
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted">{SPENDING_CONTROLS_COPY.capRowLabel}</dt>
          <dd className="m-0 font-semibold text-foreground tabular-nums">
            {status.spendingCapCents !== null
              ? formatUsdCents(status.spendingCapCents)
              : SPENDING_CONTROLS_COPY.capUnset}
          </dd>
        </div>
      </dl>
      <div className="mt-4">
        <Button variant="secondary" className="px-3 py-1.5 text-caption" onClick={onEdit}>
          {SPENDING_CONTROLS_COPY.editControls}
        </Button>
      </div>
    </section>
  );
}
