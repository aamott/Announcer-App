/**
 * Scheduling fieldsets for the announcement editor: the "When should it
 * show?" segmented radios, the conditional "Starts" datetime input, and the
 * "Ends" fieldset. Purely presentational — the parent editor owns the draft
 * state and derives the validation flags passed in.
 */
import { useId } from 'react';
import { Input, cn } from '@announceit/ui';
import type { DraftEndsMode, DraftTiming } from './announcementDrafts.js';

/** Shared field stack + label spacing inside the editor form. */
const fieldClass = 'flex flex-col gap-2';

/** Derives the initial timing radio from existing values. */
export function timingOf(
  initial: { readonly published?: boolean; readonly startsAt?: string | null } | null | undefined,
): DraftTiming {
  if (initial?.published === false) return 'draft';
  if (initial?.startsAt) {
    const start = Date.parse(initial.startsAt);
    if (!Number.isNaN(start) && start > Date.now()) return 'schedule';
  }
  return 'live';
}

const TIMING_OPTIONS: readonly { value: DraftTiming; label: string }[] = [
  { value: 'live', label: 'Live now' },
  { value: 'schedule', label: 'Schedule' },
  { value: 'draft', label: 'Draft' },
];

export interface AnnouncementScheduleFieldsProps {
  readonly busy: boolean;
  readonly timing: DraftTiming;
  readonly onTimingChange: (timing: DraftTiming) => void;
  readonly startInput: string;
  readonly onStartInputChange: (value: string) => void;
  readonly startMissing: boolean;
  readonly endsMode: DraftEndsMode;
  readonly onEndsModeChange: (mode: DraftEndsMode) => void;
  readonly endInput: string;
  readonly onEndInputChange: (value: string) => void;
  readonly endMissing: boolean;
  readonly windowInverted: boolean;
}

export function AnnouncementScheduleFields({
  busy,
  timing,
  onTimingChange,
  startInput,
  onStartInputChange,
  startMissing,
  endsMode,
  onEndsModeChange,
  endInput,
  onEndInputChange,
  endMissing,
  windowInverted,
}: AnnouncementScheduleFieldsProps) {
  const ids = useId();
  const fieldId = (name: string) => `${ids}-${name}`;

  return (
    <>
      {/*
       * "When should it show?" — visually-hidden native radios (keyboard
       * arrow-key behavior comes free) with state-driven segment styling.
       */}
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-1 text-caption font-semibold text-foreground">
          When should it show?
        </legend>
        <div
          className="grid grid-cols-3 gap-1 rounded-control border border-border bg-canvas p-1"
          role="presentation"
        >
          {TIMING_OPTIONS.map((option) => {
            const checked = timing === option.value;
            return (
              <label key={option.value} className="block cursor-pointer">
                <input
                  type="radio"
                  name={fieldId('timing')}
                  value={option.value}
                  checked={checked}
                  disabled={busy}
                  className="peer sr-only"
                  onChange={() => onTimingChange(option.value)}
                />
                <span
                  className={cn(
                    `
                      block rounded-control px-2 py-1.5 text-center text-caption font-semibold
                      transition-feedback
                      peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1
                      peer-focus-visible:outline-primary
                    `,
                    checked
                      ? 'border border-primary bg-primary-subtle text-primary'
                      : 'border border-transparent text-muted',
                  )}
                >
                  {option.label}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {timing === 'schedule' ? (
        <div className={fieldClass}>
          <label htmlFor={fieldId('starts')}>Starts</label>
          <Input
            id={fieldId('starts')}
            type="datetime-local"
            value={startInput}
            disabled={busy}
            onChange={(e) => onStartInputChange(e.target.value)}
          />
          {startMissing ? (
            <p className="m-0 text-micro text-danger">Pick a start date and time.</p>
          ) : null}
        </div>
      ) : null}

      <fieldset className="m-0 rounded-control border border-border px-3 py-2.5">
        <legend className="px-1 text-caption font-semibold text-foreground">Ends</legend>
        <label className="flex items-center gap-2 py-0.5 text-caption text-foreground">
          <input
            type="radio"
            name={fieldId('ends')}
            checked={endsMode === 'manual'}
            disabled={busy}
            className="accent-current"
            onChange={() => onEndsModeChange('manual')}
          />
          Until I end it
        </label>
        <label className="flex flex-wrap items-center gap-2 py-0.5 text-caption text-foreground">
          <input
            type="radio"
            name={fieldId('ends')}
            checked={endsMode === 'auto'}
            disabled={busy}
            className="accent-current"
            onChange={() => onEndsModeChange('auto')}
          />
          Automatically on
          <input
            type="date"
            aria-label="End date"
            value={endInput}
            disabled={busy || endsMode !== 'auto'}
            className="
              rounded-control border border-border bg-surface px-2 py-1 text-micro text-foreground
            "
            onChange={(e) => onEndInputChange(e.target.value)}
          />
        </label>
        {endsMode === 'auto' ? (
          <p className="m-0 mt-1 text-micro text-muted">
            It shows through the end of that day, then comes down.
          </p>
        ) : null}
        {endMissing ? <p className="m-0 mt-1 text-micro text-danger">Pick an end date.</p> : null}
        {windowInverted ? (
          <p className="m-0 mt-1 text-micro text-danger">The end must be after the start.</p>
        ) : null}
      </fieldset>
    </>
  );
}
