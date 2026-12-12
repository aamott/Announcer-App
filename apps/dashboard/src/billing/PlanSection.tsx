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
import { useState } from 'react';
import type { BillingStatus, Tier } from '@announceit/types';
import { Badge, Button, ConfirmDialog } from '@announceit/ui';
import { planChangeCopy, planChangeTransition, planRows } from './billingCopy.js';

const TIER_ORDER: Record<Tier, number> = { free: 0, standard: 1, premium: 2 };

export interface PlanSectionProps {
  readonly status: BillingStatus;
  readonly busy: boolean;
  /** Persist handler; resolves true when the change succeeded. */
  readonly onChangeTier: (tier: Tier) => Promise<boolean>;
}

export function PlanSection({ status, busy, onChangeTier }: PlanSectionProps) {
  const [pendingTier, setPendingTier] = useState<Tier | null>(null);
  const [confirming, setConfirming] = useState(false);

  const copy = pendingTier !== null ? planChangeCopy(status.tier, pendingTier) : null;

  async function handleConfirm() {
    if (pendingTier === null) return;
    setConfirming(true);
    const changed = await onChangeTier(pendingTier);
    setConfirming(false);
    if (changed) setPendingTier(null);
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
          if (!current) {
            actionLabel = TIER_ORDER[row.tier] < TIER_ORDER[status.tier] ? 'Downgrade' : 'Upgrade';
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
              {current ? (
                <Badge tone="primary" className="shrink-0">
                  Current plan
                </Badge>
              ) : (
                <Button
                  variant="secondary"
                  className="shrink-0 px-3 py-1.5 text-caption"
                  disabled={busy}
                  onClick={() => setPendingTier(row.tier)}
                >
                  {actionLabel}
                </Button>
              )}
            </div>
          );
        })}
      </div>

      {pendingTier !== null && copy ? (
        <ConfirmDialog
          open
          title={copy.title}
          description={
            <div className="flex flex-col gap-2">
              <p className="m-0 font-semibold text-foreground">
                {planChangeTransition(status.tier, pendingTier)}
              </p>
              <ul className="m-0 list-disc pl-5">
                {copy.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
              <p className="m-0">{copy.stripeNote}</p>
            </div>
          }
          confirmLabel={copy.confirmLabel}
          destructive={copy.downgrade}
          loading={confirming}
          onConfirm={() => void handleConfirm()}
          onCancel={() => setPendingTier(null)}
        />
      ) : null}
    </section>
  );
}
