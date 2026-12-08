/**
 * Billing — cost-control console (plan:billing-analytics-account-refresh;
 * visual spec: plans/ui-overhaul/mockup/billing-*.html).
 *
 * Hierarchy: one account-level alert banner first, then the current-period
 * hero (accrued cost, cap meter, plan/reset), then usage, overage controls,
 * and compact plan selection. Built entirely around the `/billing/status`
 * payload.
 *
 * Honesty rules (non-negotiable):
 * - Stripe is the billing source of truth; every money figure here is an
 *   informational estimate. The dashboard never computes billable charges.
 * - A billing fetch failure NEVER renders a restricted/cap warning — the
 *   architecture fails open and so does this page.
 * - No fake card details, invoice rows, projected costs, or restricted-state
 *   data the API does not provide. Payment-method and invoice sections are
 *   reserved integration points that render nothing until real endpoints
 *   exist (see the null-rendering slots at the bottom of this file).
 * - Cap enforcement is best-effort and fails open; copy never calls it a
 *   guarantee.
 *
 * DECISION 4 — RULED (plans/ui-overhaul/00-direction.md): PAYG is postponed
 * to release 1.1; the launch model is flat tiers + view-allowance caps. Every PAYG
 * control and PAYG figure is HIDDEN behind the single `PAYG_CONTROLS_VISIBLE`
 * seam in `billing/billingCopy.ts` — the spending-cap controls stay as an
 * independent cost-control boundary alongside the launch view-allowance cap.
 * Reactivation: `plan:release-1.1-payg` / `plan:payg-execution-loop`.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { BillingStatus, Tier } from '@announceit/types';
import {
  AlertBanner,
  Badge,
  type BadgeTone,
  Button,
  Skeleton,
  StatusMessage,
  UsageMeter,
  type UsageMeterState,
} from '@announceit/ui';
import { PermissionGate } from '../auth/PermissionGate.js';
import { Page } from '../components/Page.js';
import { changeSubscription, updatePayg, useBillingStatus } from '../api/billing.js';
import { formatShortDateUtc, formatUsdCents } from '../format.js';
import { formatViews } from '../analytics/metrics.js';
import {
  billingBanner,
  PAYG_CONTROLS_VISIBLE,
  SPENDING_CONTROLS_COPY,
  TIER_DISPLAY_NAMES,
} from '../billing/billingCopy.js';
import { CapControlsSheet } from '../billing/CapControlsSheet.js';
import { PlanSection } from '../billing/PlanSection.js';

/** Subscription status badge tone mapping (canonical state table §2.2). */
const STATUS_BADGE: Record<BillingStatus['status'], { tone: BadgeTone; label: string }> = {
  active: { tone: 'success', label: 'Active' },
  past_due: { tone: 'danger', label: 'Payment failed' },
  incomplete: { tone: 'warning', label: 'Setup incomplete' },
  canceled: { tone: 'neutral', label: 'Canceled' },
};

/** Map the server spending state onto the meter's semantic slots. */
function meterState(status: BillingStatus): UsageMeterState {
  switch (status.spending.state) {
    case 'capped':
      return 'danger';
    case 'warn_80':
    case 'warn_90':
      return 'warning';
    default:
      return 'healthy';
  }
}

function BillingPanel() {
  const { status, loading, error, apply, reload } = useBillingStatus();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [capSheetOpen, setCapSheetOpen] = useState(false);

  if (loading) {
    // Fixed-geometry skeletons matching the final hierarchy: hero first, then
    // two section shapes. Never an alert-shaped placeholder — the healthy
    // state has no banner, so flashing one would mislead.
    return (
      <div className="flex flex-col gap-5" aria-label="Loading billing">
        <Skeleton className="h-36" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
    );
  }

  if (error || !status) {
    // Fail open: no restricted warning, no fabricated state — only the honest
    // unavailability message and a retry.
    return (
      <AlertBanner tone="danger" title="Billing information is unavailable">
        <p className="m-0 text-muted">
          We could not load your subscription and usage status. No billing changes were made.
        </p>
        <div className="mt-2.5">
          <Button variant="secondary" className="px-3 py-1.5 text-caption" onClick={reload}>
            Try again
          </Button>
        </div>
      </AlertBanner>
    );
  }

  async function run(work: () => Promise<BillingStatus>, success: string): Promise<boolean> {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      apply(await work());
      setNotice(success);
      return true;
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Action failed');
      return false;
    } finally {
      setBusy(false);
    }
  }

  const banner = billingBanner(status);
  const servingRestricted = status.servingRestriction.billableUsageBlocked;
  const allowanceRestricted = status.servingRestriction.allowanceRestricted;
  const moneyCapRestricted = status.servingRestriction.spendingCapBlocked;
  const resetDate = formatShortDateUtc(status.currentPeriodEnd);
  const capCents = status.spendingCapCents;

  return (
    <div className="flex flex-col gap-5">
      {/* One account-level banner, directly under the heading, above all
          billing content. Highest-precedence state only. */}
      {banner ? (
        <AlertBanner tone={banner.tone} title={banner.title}>
          <p className="m-0 text-muted">{banner.body}</p>
          {banner.action === 'cap' ? (
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Button className="px-3 py-1.5 text-caption" onClick={() => setCapSheetOpen(true)}>
                {banner.actionLabel}
              </Button>
              <Link
                to="/analytics"
                className="
                  inline-flex items-center justify-center gap-1.5 rounded-control border
                  border-border bg-surface px-3 py-1.5 text-caption font-semibold text-foreground
                  transition-feedback
                "
              >
                Review usage
              </Link>
            </div>
          ) : null}
        </AlertBanner>
      ) : null}
      {notice ? <StatusMessage tone="success">{notice}</StatusMessage> : null}
      {actionError ? <StatusMessage tone="error">{actionError}</StatusMessage> : null}

      {/* Hero: current-period cost control */}
      <section
        className="rounded-card border border-border bg-surface p-4 shadow-card md:p-5"
        aria-label="Current billing period"
      >
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="m-0 text-title font-semibold text-foreground">Current period</h2>
          <span className="text-caption text-muted">Resets {resetDate}</span>
        </div>
        <div className="grid gap-5 md:grid-cols-3 md:gap-6">
          <div>
            <h3 className="m-0 text-micro font-semibold tracking-wider text-muted uppercase">
              Accrued this period
            </h3>
            <p className="m-0 mt-1 text-heading font-semibold text-foreground tabular-nums">
              {formatUsdCents(status.accruedCents)}
            </p>
            <dl className="m-0 mt-2 flex flex-col gap-1 text-caption text-muted">
              <div className="flex items-baseline justify-between gap-3">
                <dt>Base subscription</dt>
                <dd className="m-0 text-foreground tabular-nums">
                  {formatUsdCents(status.baseCents)}
                </dd>
              </div>
              {/* Decision-4 seam: the PAYG estimate is hidden at launch. */}
              {PAYG_CONTROLS_VISIBLE ? (
                <div className="flex items-baseline justify-between gap-3">
                  <dt>Est. pay as you go</dt>
                  <dd className="m-0 text-foreground tabular-nums">
                    {formatUsdCents(status.paygCents)}
                  </dd>
                </div>
              ) : null}
            </dl>
            <p className="m-0 mt-2 text-micro text-muted">
              Estimate only — Stripe determines final charges.
            </p>
          </div>
          <div>
            <h3 className="m-0 text-micro font-semibold tracking-wider text-muted uppercase">
              Spending cap
            </h3>
            {capCents !== null && capCents > 0 ? (
              <UsageMeter
                className="mt-2"
                value={status.accruedCents}
                max={capCents}
                state={meterState(status)}
                label={`of ${formatUsdCents(capCents)} cap`}
                description={
                  <>
                    <span className="text-foreground tabular-nums">
                      {formatUsdCents(status.accruedCents)}
                    </span>{' '}
                    used ·{' '}
                    <span className="font-semibold text-foreground tabular-nums">
                      {formatUsdCents(Math.max(0, capCents - status.accruedCents))}
                    </span>{' '}
                    remaining
                  </>
                }
              />
            ) : (
              <p className="m-0 mt-2 text-caption text-muted">
                No spending cap set.
                {status.paygAvailable ? ' Set one to bound monthly spend.' : ''}
              </p>
            )}
          </div>
          <div className="flex flex-col items-start gap-2">
            <h3 className="m-0 text-micro font-semibold tracking-wider text-muted uppercase">
              Plan
            </h3>
            <p className="m-0 text-body text-foreground">
              <span className="font-semibold">{TIER_DISPLAY_NAMES[status.tier]}</span>
              {' · '}
              <Badge tone={STATUS_BADGE[status.status].tone}>
                {STATUS_BADGE[status.status].label}
              </Badge>
            </p>
            <p className="m-0 text-caption text-muted">
              {status.baseCents > 0 ? `${formatUsdCents(status.baseCents)}/mo` : 'Free'} · resets{' '}
              {resetDate}
            </p>
            {status.paygAvailable ? (
              <Button
                className="mt-1 px-3 py-1.5 text-caption"
                onClick={() => setCapSheetOpen(true)}
              >
                {moneyCapRestricted && !allowanceRestricted
                  ? 'Raise spending cap'
                  : 'Adjust spending cap'}
              </Button>
            ) : null}
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-billing-body">
        <div className="flex min-w-0 flex-col gap-5">
          {/* Usage this period */}
          <section
            className="rounded-card border border-border bg-surface p-4 shadow-card md:p-5"
            aria-label="Usage this period"
          >
            <h2 className="m-0 text-title font-semibold text-foreground">Usage this period</h2>
            <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-heading font-semibold text-foreground tabular-nums">
                {formatViews(status.viewsThisPeriod)}
              </span>
              <span className="text-caption text-muted">
                billable views · across widgets you own
              </span>
            </div>
            <UsageMeter
              className="mt-3"
              value={status.viewsThisPeriod}
              max={status.includedViews || 1}
              label={`Included allowance — ${formatViews(status.includedViews)} views/mo`}
            />
            <dl className="m-0 mt-3 flex flex-col gap-1 text-caption text-muted">
              <div className="flex items-baseline justify-between gap-3">
                <dt>Views beyond included allowance</dt>
                <dd className="m-0 text-foreground tabular-nums">
                  {formatViews(Math.max(0, status.viewsThisPeriod - status.includedViews))}
                </dd>
              </div>
              {/* Decision-4 seam: the PAYG estimate is hidden at launch. */}
              {PAYG_CONTROLS_VISIBLE ? (
                <div className="flex items-baseline justify-between gap-3">
                  <dt>Est. pay as you go</dt>
                  <dd className="m-0 text-foreground tabular-nums">
                    {formatUsdCents(status.paygCents)}
                  </dd>
                </div>
              ) : null}
            </dl>
            {servingRestricted ? (
              <p
                className="
                  m-0 mt-3 rounded-control border border-border bg-canvas px-3 py-2 text-micro
                  text-muted
                "
              >
                Usage after restriction is not billable.{' '}
                {allowanceRestricted
                  ? 'Reaching the included allowance pauses additional billable serving.'
                  : 'Reaching the spending cap pauses additional billable serving.'}{' '}
                Enforcement is best-effort and fails open, so these caps are protection, not a
                guarantee.
              </p>
            ) : null}
            <div className="mt-3">
              <Link to="/analytics" className="text-caption font-semibold text-primary underline">
                View analytics
              </Link>
            </div>
            <ul className="m-0 mt-3 list-disc pl-5 text-micro text-muted">
              <li>Included allowance resets {resetDate}.</li>
              {!status.paygEnabled ? <li>The included allowance is a serving limit.</li> : null}
              <li>Analytics are informational, not the billing ledger.</li>
            </ul>
          </section>

          {/* Reserved invoice slot — renders nothing until a real endpoint exists. */}
          <InvoicesSection />

          {/* Spending controls — cap stays at launch; PAYG rows are hidden
              behind the decision-4 seam inside the section. */}
          <SpendingControlsSection status={status} onEdit={() => setCapSheetOpen(true)} />
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <PlanSection
            status={status}
            busy={busy}
            onChangeTier={(tier: Tier) =>
              run(() => changeSubscription(tier), `Switched to ${TIER_DISPLAY_NAMES[tier]}.`)
            }
          />

          {/* Reserved payment-method slot — renders nothing until Stripe support exists. */}
          <PaymentMethodSection />

          {/* Launch-final copy (decision 4). 1.1 reactivation: restore the
              pay-as-you-go mention alongside the estimate rows. */}
          <p className="m-0 px-1 text-micro text-muted">
            Final charges are determined by Stripe — the billing source of truth. Accrued figures on
            this page are informational estimates, and serving-cap enforcement is best-effort: it
            fails open if billing data cannot be loaded.
          </p>
        </div>
      </div>

      {status.paygAvailable ? (
        <CapControlsSheet
          open={capSheetOpen}
          status={status}
          busy={busy}
          onClose={() => setCapSheetOpen(false)}
          onSave={(enabled, cap) =>
            run(() => updatePayg({ enabled, spendingCapCents: cap }), 'Spending controls saved.')
          }
        />
      ) : null}
    </div>
  );
}

/**
 * Spending-controls readout. The cap row and edit action always render for
 * tiers with possible monthly charges as an independent money-cap boundary.
 * The PAYG row is hidden (not disabled) behind the decision-4 seam
 * (`PAYG_CONTROLS_VISIBLE`) until the 1.1 execution loop exists; every string
 * flows from `SPENDING_CONTROLS_COPY`, so reactivation touches no structure.
 */
function SpendingControlsSection({
  status,
  onEdit,
}: {
  readonly status: BillingStatus;
  readonly onEdit: () => void;
}) {
  if (!status.paygAvailable) {
    return (
      <section
        className="rounded-card border border-border bg-surface p-4 shadow-card md:p-5"
        aria-label={SPENDING_CONTROLS_COPY.sectionTitle}
      >
        <h2 className="m-0 text-title font-semibold text-foreground">
          {SPENDING_CONTROLS_COPY.sectionTitle}
        </h2>
        <p className="m-0 mt-3 text-caption text-muted">
          {PAYG_CONTROLS_VISIBLE
            ? SPENDING_CONTROLS_COPY.paygUnavailable(status.tier)
            : SPENDING_CONTROLS_COPY.capUnavailable(status.tier)}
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
        {PAYG_CONTROLS_VISIBLE ? (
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

/**
 * RESERVED INTEGRATION POINT — invoices.
 *
 * No invoice or receipt endpoint exists today, so this renders nothing: no
 * sample rows, no dead "Receipt" buttons. When the Stripe Billing Portal or an
 * invoice-summary API lands, mount the compact table (Date / Description /
 * Amount / Status / Receipt) here inside the left column.
 */
function InvoicesSection() {
  return null;
}

/**
 * RESERVED INTEGRATION POINT — payment method.
 *
 * No endpoint exposes card brand/last4 today, so this renders nothing — no
 * fake "Visa •••• 4242". Target slot: card summary + manage via the Stripe
 * Billing Portal, in the right rail under Plan.
 */
function PaymentMethodSection() {
  return null;
}

export function BillingPage() {
  return (
    <Page title="Billing" subtitle="Plan, usage, and spending.">
      <PermissionGate
        capability="billing.manage"
        fallback={<StatusMessage tone="info">Only the owner can manage billing.</StatusMessage>}
      >
        <BillingPanel />
      </PermissionGate>
    </Page>
  );
}
