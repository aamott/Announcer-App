/**
 * Compact plan selection (plan:billing-analytics-account-refresh).
 *
 * Plan rows are a decision list, not a marketing grid: cost/cap health outranks
 * plan comparison on the billing page, so the section stays in the rail.
 * Changes confirm once in a real `ConfirmDialog` (never `window.confirm`) with
 * honest consequences — including what the backend does NOT do (no automatic
 * deletion of over-limit resources). On success the page applies the
 * server-returned billing status rather than mutating the tier locally.
 */
import { useState, type ReactNode } from 'react';
import type { BillingStatus, Tier } from '@announceit/types';
import { Badge, Button, ConfirmDialog } from '@announceit/ui';
import {
  planChangeCopy,
  planChangeTransition,
  planRows,
  TIER_DISPLAY_NAMES,
} from './billingCopy.js';

const TIER_ORDER: Record<Tier, number> = { free: 0, standard: 1, premium: 2 };

export interface PlanSectionProps {
  readonly status: BillingStatus;
  readonly busy: boolean;
  /** Persist handler; resolves true when the change succeeded. */
  readonly onChangeTier: (tier: Tier) => Promise<boolean>;
}

export function PlanSection({ status, busy, onChangeTier }: PlanSectionProps) {
  const [pendingTier, setPendingTier] = useState<Tier | null>(null);
  const checkoutAvailable = status.checkoutAvailable !== false;
  const checkoutPendingTier = status.checkoutPendingTier ?? null;
  const paymentUnresolved = status.status === 'past_due' || status.status === 'incomplete';

  const copy = pendingTier !== null ? planChangeCopy(status.tier, pendingTier) : null;

  async function handleConfirm() {
    if (pendingTier === null) return;
    if (await onChangeTier(pendingTier)) setPendingTier(null);
  }

  return (
    <section
      className="rounded-card border border-border bg-surface p-4 shadow-card md:p-5"
      aria-label="Plan"
    >
      <h2 className="m-0 text-title font-semibold text-foreground">Plan</h2>
      <div className="mt-3 flex flex-col divide-y divide-border">
        {planRows().map((row) => {
          const current = row.tier === status.tier;
          let actionLabel: string | null = null;
          let rowAction: ReactNode;
          if (!current) {
            actionLabel = TIER_ORDER[row.tier] < TIER_ORDER[status.tier] ? 'Downgrade' : 'Upgrade';
          }
          if (current) {
            rowAction = (
              <Badge tone="primary" className="shrink-0">
                Current plan
              </Badge>
            );
          } else if (checkoutPendingTier === row.tier) {
            rowAction = (
              <Button
                className="shrink-0 px-3 py-1.5 text-caption"
                disabled={busy || !checkoutAvailable}
                onClick={() => void onChangeTier(checkoutPendingTier)}
              >
                Resume checkout
              </Button>
            );
          } else {
            rowAction = (
              <Button
                variant="secondary"
                className="shrink-0 px-3 py-1.5 text-caption"
                disabled={
                  busy ||
                  (row.tier !== 'free' && paymentUnresolved) ||
                  (status.tier === 'free' && !checkoutAvailable) ||
                  (checkoutPendingTier !== null && row.tier !== 'free')
                }
                onClick={() => setPendingTier(row.tier)}
              >
                {status.tier === 'free' ? 'Choose plan' : actionLabel}
              </Button>
            );
          }
          return (
            <div key={row.tier} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="m-0 text-body font-semibold text-foreground">
                  {row.name}{' '}
                  <span className="ml-1 text-caption font-normal text-muted">{row.priceLabel}</span>
                </p>
                <p className="m-0 text-micro text-muted">{row.limitsLabel}</p>
              </div>
              {rowAction}
            </div>
          );
        })}
      </div>

      {checkoutPendingTier ? (
        <p className="m-0 mt-3 text-micro text-muted">
          Your {checkoutPendingTier === 'standard' ? 'Standard' : 'Premium'} checkout session
          expires automatically. Resume it to continue, or wait until it expires before choosing a
          different paid plan.
        </p>
      ) : null}
      {status.tier === 'free' && !checkoutAvailable ? (
        <p className="m-0 mt-3 text-micro text-muted">
          Online checkout is temporarily unavailable.
        </p>
      ) : null}

      {pendingTier !== null && copy ? (
        <ConfirmDialog
          open
          title={copy.title}
          description={
            <div className="flex flex-col gap-2">
              <p className="m-0 font-semibold text-foreground">
                {status.tier === 'free'
                  ? `Start a ${TIER_DISPLAY_NAMES[pendingTier]} subscription`
                  : planChangeTransition(status.tier, pendingTier)}
              </p>
              <ul className="m-0 list-disc pl-5">
                {copy.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
              <p className="m-0">
                {status.tier === 'free'
                  ? 'Stripe securely collects payment and manages your recurring subscription.'
                  : copy.stripeNote}
              </p>
            </div>
          }
          confirmLabel={status.tier === 'free' ? 'Continue to checkout' : copy.confirmLabel}
          destructive={status.tier !== 'free' && copy.downgrade}
          loading={busy}
          onConfirm={() => void handleConfirm()}
          onCancel={() => setPendingTier(null)}
        />
      ) : null}
    </section>
  );
}
