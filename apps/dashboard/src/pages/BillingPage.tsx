/**
 * Billing UI (WP-11). Renders subscription, usage, PAYG controls, and spending
 * warnings from the API's `/billing/status`. Owner-only. Stripe is the billing
 * source of truth — this screen shows informational usage and triggers Stripe
 * actions via the API; it never computes billable charges itself.
 */
import { useState } from 'react';
import { cva } from 'class-variance-authority';
import type { BillingStatus, SpendingState, Tier } from '@announceit/types';
import { TIER_LIMITS } from '@announceit/types';
import { cn, cardVariants, Button, Input, Spinner, StatusMessage } from '@announceit/ui';
import { PermissionGate } from '../auth/PermissionGate.js';
import { Page } from '../components/Page.js';
import { changeSubscription, updatePayg, useBillingStatus } from '../api/billing.js';

const PLAN_TIERS: Tier[] = ['free', 'standard', 'premium'];

/** Plan tile surface; the current plan is highlighted with a primary border. */
const planVariants = cva('flex flex-col gap-2 rounded-card border bg-canvas p-3', {
  variants: {
    current: {
      true: 'border-primary-solid',
      false: 'border-border',
    },
  },
});

function usd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** Maps a spending state to a user-facing warning banner, or null when ok. */
function spendingBanner(state: SpendingState): { tone: 'warning' | 'error'; text: string } | null {
  switch (state) {
    case 'warn_80':
      return { tone: 'warning', text: 'You have used 80% of your spending cap.' };
    case 'warn_90':
      return { tone: 'warning', text: 'You have used 90% of your spending cap.' };
    case 'capped':
      return {
        tone: 'error',
        text: 'Spending cap reached. Additional billable usage is paused and widgets show a temporary unavailable message.',
      };
    default:
      return null;
  }
}

function BillingPanel() {
  const { status, loading, error, apply, reload } = useBillingStatus();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (loading) return <Spinner label="Loading billing" />;
  if (error) return <StatusMessage tone="error">{error}</StatusMessage>;
  if (!status) return <StatusMessage tone="error">No billing information available.</StatusMessage>;

  async function run(work: () => Promise<BillingStatus>, success: string) {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      apply(await work());
      setNotice(success);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4">
      {(() => {
        const banner = spendingBanner(status.spending.state);
        return banner ? <StatusMessage tone={banner.tone}>{banner.text}</StatusMessage> : null;
      })()}
      {notice ? <StatusMessage tone="success">{notice}</StatusMessage> : null}
      {actionError ? <StatusMessage tone="error">{actionError}</StatusMessage> : null}

      <SubscriptionCard
        status={status}
        busy={busy}
        onChange={(t) => run(() => changeSubscription(t), `Switched to ${t}.`)}
      />
      <UsageCard status={status} />
      <PaygCard
        status={status}
        busy={busy}
        onSave={(enabled, capCents) =>
          run(() => updatePayg({ enabled, spendingCapCents: capCents }), 'PAYG settings saved.')
        }
      />

      <p className="text-caption text-muted">
        Stripe is the source of truth for all charges. Usage shown here is informational.
      </p>
      <div>
        <Button variant="secondary" onClick={reload} disabled={busy}>
          Refresh
        </Button>
      </div>
    </div>
  );
}

function SubscriptionCard({
  status,
  busy,
  onChange,
}: {
  status: BillingStatus;
  busy: boolean;
  onChange: (tier: Tier) => void;
}) {
  return (
    <section className={cn(cardVariants(), 'flex flex-col gap-3')} aria-label="Subscription">
      <h2 className="text-title">Subscription</h2>
      <div className="flex flex-wrap justify-between gap-3">
        <span>
          Current plan: <strong>{status.tier}</strong> ({status.status})
        </span>
        <span className="text-caption text-muted">
          {status.baseCents > 0 ? `${usd(status.baseCents)}/mo` : 'Free'}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {PLAN_TIERS.map((tier) => {
          const current = tier === status.tier;
          return (
            <div key={tier} className={planVariants({ current })}>
              <strong>{tier}</strong>
              <span className="text-caption text-muted">
                {TIER_LIMITS[tier].maxWidgets} widgets ·{' '}
                {TIER_LIMITS[tier].maxCollaborators === null
                  ? 'unlimited'
                  : TIER_LIMITS[tier].maxCollaborators}{' '}
                collaborators
              </span>
              <Button
                variant={current ? 'secondary' : 'primary'}
                disabled={current || busy}
                onClick={() => {
                  if (window.confirm(`Change your plan to ${tier}?`)) onChange(tier);
                }}
              >
                {current ? 'Current plan' : `Switch to ${tier}`}
              </Button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function UsageCard({ status }: { status: BillingStatus }) {
  return (
    <section className={cn(cardVariants(), 'flex flex-col gap-3')} aria-label="Usage">
      <h2 className="text-title">Usage this period</h2>
      <div className="flex flex-wrap justify-between gap-3">
        <span>
          {status.viewsThisPeriod.toLocaleString()} / {status.includedViews.toLocaleString()} views
        </span>
        <span className="text-caption text-muted">Est. PAYG: {usd(status.paygCents)}</span>
      </div>
      <progress
        className="h-2 w-full progress-primary"
        max={status.includedViews || 1}
        value={Math.min(status.viewsThisPeriod, status.includedViews || 1)}
        aria-label="Included views used"
      />
    </section>
  );
}

function PaygCard({
  status,
  busy,
  onSave,
}: {
  status: BillingStatus;
  busy: boolean;
  onSave: (enabled: boolean, capCents: number | null) => void;
}) {
  const [enabled, setEnabled] = useState(status.paygEnabled);
  const [capDollars, setCapDollars] = useState(
    status.spendingCapCents !== null ? (status.spendingCapCents / 100).toString() : '',
  );

  if (!status.paygAvailable) {
    return (
      <section className={cn(cardVariants(), 'flex flex-col gap-3')} aria-label="Pay as you go">
        <h2 className="text-title">Pay as you go</h2>
        <StatusMessage tone="info">
          PAYG is not available on the {status.tier} plan. Upgrade to enable it.
        </StatusMessage>
      </section>
    );
  }

  const capCents = capDollars.trim() === '' ? null : Math.round(Number(capDollars) * 100);
  const capInvalid = enabled && (capCents === null || !Number.isFinite(capCents) || capCents <= 0);

  return (
    <section className={cn(cardVariants(), 'flex flex-col gap-3')} aria-label="Pay as you go">
      <h2 className="text-title">Pay as you go</h2>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          aria-label="Enable pay as you go"
        />
        <span>Enable PAYG for overage views</span>
      </label>
      <div className="flex flex-col gap-1">
        <label htmlFor="cap">Monthly spending cap (USD)</label>
        <Input
          id="cap"
          type="number"
          min="0"
          step="0.01"
          value={capDollars}
          onChange={(e) => setCapDollars(e.target.value)}
          placeholder="e.g. 50.00"
        />
        <span className="text-caption text-muted">
          Covers subscription + PAYG. Required to enable PAYG.
        </span>
      </div>
      <div>
        <Button
          disabled={busy || capInvalid}
          onClick={() => {
            if (window.confirm('Save PAYG settings?')) onSave(enabled, capCents);
          }}
        >
          Save PAYG settings
        </Button>
      </div>
    </section>
  );
}

export function BillingPage() {
  return (
    <Page title="Billing" subtitle="Subscription, pay-as-you-go, and spending caps.">
      <PermissionGate
        capability="billing.manage"
        fallback={<StatusMessage tone="info">Only the owner can manage billing.</StatusMessage>}
      >
        <BillingPanel />
      </PermissionGate>
    </Page>
  );
}
