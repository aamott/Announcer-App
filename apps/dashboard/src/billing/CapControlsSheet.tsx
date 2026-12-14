/**
 * Spending-cap / PAYG controls sheet (plan:billing-analytics-account-refresh).
 *
 * Layout per mockup billing-capped.html's "Adjust spending cap" dialog,
 * implemented with the shared `Sheet` primitive (focus trap, Escape/backdrop
 * dismissal, focus return — bottom sheet on phones).
 *
 * DECISION 4 (ruled): the PAYG switch is HIDDEN at launch behind
 * `PAYG_CONTROLS_VISIBLE` — the cap input is the launch model and always
 * renders. While the switch is hidden the `enabled` state simply round-trips
 * the server value, so saving a cap never silently mutates PAYG state.
 * Reactivation: flip the flag; the layout already contains the seam.
 *
 * Mutation honesty: saving posts to `/billing/payg` and the page applies the
 * server-returned billing status — no local optimistic fabrication.
 */
import { useEffect, useState } from 'react';
import type { BillingStatus } from '@announceit/types';
import { Button, FormField, Input, Sheet, StatusMessage, Switch } from '@announceit/ui';
import { formatUsdCents } from '../format.js';
import { PAYG_CONTROLS_VISIBLE, SPENDING_CONTROLS_COPY as COPY } from './billingCopy.js';

export interface CapControlsSheetProps {
  readonly open: boolean;
  readonly status: BillingStatus;
  readonly busy: boolean;
  readonly onClose: () => void;
  /** Persist handler; receives the desired state. Errors surface in-page. */
  readonly onSave: (enabled: boolean, capCents: number | null) => Promise<boolean>;
}

/**
 * Parses a dollar input into whole cents, or null when blank.
 * Returns NaN-cents via `null`+invalid flag for non-numeric input.
 */
function parseCapInput(raw: string): { capCents: number | null; valid: boolean } {
  const trimmed = raw.trim();
  if (trimmed === '') return { capCents: null, valid: true };
  const dollars = Number(trimmed);
  const capCents = Math.round(dollars * 100);
  if (!Number.isInteger(capCents) || capCents <= 0 || capCents > 2_147_483_647)
    return { capCents: null, valid: false };
  return { capCents, valid: true };
}

export function CapControlsSheet({ open, status, busy, onClose, onSave }: CapControlsSheetProps) {
  const [enabled, setEnabled] = useState(status.paygEnabled);
  const [capDollars, setCapDollars] = useState(
    status.spendingCapCents !== null ? (status.spendingCapCents / 100).toString() : '',
  );
  const [error, setError] = useState<string | null>(null);

  // Re-seed the form from the latest server status each time the sheet opens.
  useEffect(() => {
    if (open) {
      setEnabled(status.paygEnabled);
      setCapDollars(
        status.spendingCapCents !== null ? (status.spendingCapCents / 100).toString() : '',
      );
      setError(null);
    }
  }, [open, status.paygEnabled, status.spendingCapCents]);

  const { capCents, valid } = parseCapInput(capDollars);
  const capInvalid = !valid || (enabled && capCents === null);
  // Blocking warning state (spec §3.3): a cap below current accrued spend may
  // restrict widgets immediately, so the confirm becomes an explicit choice.
  const alreadyExceeded = capCents !== null && capCents <= status.accruedCents;

  async function handleSave() {
    setError(null);
    const saved = await onSave(enabled, capCents);
    if (saved) {
      onClose();
    } else {
      setError('Could not save the spending controls. No changes were made.');
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={COPY.dialogTitle}
      description={COPY.dialogExplainer}
      closeLabel="Close spending cap controls"
    >
      <dl className="m-0 flex flex-col gap-1.5 text-caption text-muted">
        <div className="flex items-baseline justify-between gap-4">
          <dt>{COPY.dialogAccruedLabel}</dt>
          <dd className="m-0 font-semibold text-foreground tabular-nums">
            {formatUsdCents(status.accruedCents)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt>{COPY.dialogCurrentCapLabel}</dt>
          <dd className="m-0 font-semibold text-foreground tabular-nums">
            {status.spendingCapCents !== null
              ? formatUsdCents(status.spendingCapCents)
              : COPY.capUnset}
          </dd>
        </div>
      </dl>

      <FormField
        label={COPY.dialogCapInputLabel}
        help={COPY.dialogCapInputHelp}
        error={capInvalid ? COPY.dialogCapInvalid : undefined}
      >
        {(controlProps) => (
          <Input
            {...controlProps}
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            value={capDollars}
            onChange={(event) => setCapDollars(event.target.value)}
            placeholder="e.g. 15.00"
          />
        )}
      </FormField>

      {/* Decision-4 seam: the PAYG switch is hidden (not disabled) until the
          1.1 execution loop exists — see PAYG_CONTROLS_VISIBLE. While hidden,
          `enabled` round-trips the server value unchanged on save. */}
      {PAYG_CONTROLS_VISIBLE ? (
        <div className="flex flex-col gap-1">
          <Switch
            label={COPY.dialogPaygLabel}
            checked={enabled}
            onCheckedChange={setEnabled}
            disabled={!status.paygAvailable}
          />
          <p className="m-0 text-caption text-muted">{COPY.dialogPaygHelp(status.includedViews)}</p>
        </div>
      ) : null}

      {alreadyExceeded && valid && capCents !== null ? (
        <StatusMessage tone="warning">{COPY.dialogExceededWarning}</StatusMessage>
      ) : null}
      {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          {COPY.cancel}
        </Button>
        <Button
          variant={alreadyExceeded ? 'danger' : 'primary'}
          disabled={busy || capInvalid}
          onClick={() => void handleSave()}
        >
          {alreadyExceeded ? COPY.saveAnyway : COPY.saveCap}
        </Button>
      </div>
    </Sheet>
  );
}
