/**
 * Reusable announcement editor (evolved for plan:widget-page).
 *
 * This is the single editor surface reused by BOTH the cross-widget Content hub
 * and the widget page. It is presentational: validation lives here, but
 * persistence is injected via `onSubmit`/`onDelete` so the component stays
 * testable and free of data-access concerns.
 *
 * Field layout follows the approved Sheet editor (mockup/editor-sheet.html):
 * Title, Message, "When should it show?" (Live now / Schedule / Draft), and
 * "Ends" (until-I-end-it / automatically on a date). The scheduling fields map
 * onto the `startsAt`/`endsAt` half-open serving window
 * (plans/features/database.md); `published` remains the draft-vs-live intent
 * flag. The action row is sticky-bottom inside the scrolling sheet body so
 * Save stays reachable when the phone keyboard compresses the viewport.
 *
 * In-progress values ARE persisted locally (see `announcementDrafts.ts`) so an
 * accidental close never loses them.
 *
 * Widget selection is editor-optional:
 *   - Pass `widgetOptions` (hub "create") to render a required widget picker;
 *     the chosen id is returned in the submitted values. `initialWidgetId` may
 *     preselect one of those options for a canonical deep link.
 *   - Pass `widgetLabel` (widget page, or any edit) to show the fixed widget as
 *     read-only context with no picker.
 */
import { useEffect, useId, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Button, Input, Select, StatusMessage, Textarea, cn } from '@announceit/ui';
import {
  FEED_CONTENT,
  MAX_PUBLIC_ANNOUNCEMENT_TEXT_BYTES,
  measureAnnouncementTextBytes,
  type FeedWidgetType,
  type WidgetConfig,
} from '@announceit/types';
import { defaultWidgetConfig } from '@announceit/api-client';
import { buildPreviewDocument } from '../widgets/designer/preview.js';
import {
  DRAFT_KEY_PREFIX,
  clearDraft,
  loadDraft,
  saveDraft,
  snapshotsEqual,
  type AnnouncementDraftSnapshot,
  type DraftTiming,
} from './announcementDrafts.js';
import {
  dateInputToEndOfDayIso,
  isoToDateInput,
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
} from './scheduleInputs.js';

/** Shared field stack + label spacing inside the editor form. */
const fieldClass = 'flex flex-col gap-2';

/** Values produced by the editor on submit. */
export interface AnnouncementFormValues {
  readonly title: string;
  readonly content: string;
  readonly published: boolean;
  /** Scheduling window start (ISO) or null for "live immediately". */
  readonly startsAt: string | null;
  /** Scheduling window end (ISO, exclusive) or null for "until I end it". */
  readonly endsAt: string | null;
  readonly sortOrder: number;
  /** Present only when the editor rendered a widget picker (hub create flow). */
  readonly widgetId?: string;
}

/** A selectable widget for the picker (id + display name). */
interface AnnouncementWidgetOption {
  readonly id: string;
  readonly name: string;
  readonly type?: FeedWidgetType;
  readonly config?: WidgetConfig;
}

export interface AnnouncementEditorProps {
  /** Existing values for edit mode; omit/null for a fresh create form. */
  readonly initial?:
    | (Partial<AnnouncementFormValues> & { agentConnectionName?: string; revision?: string })
    | null
    | undefined;
  readonly draftAccountId?: string | undefined;
  /**
   * Stable id of the announcement being edited. Edit drafts are keyed by this
   * id so two announcements with identical content never share a draft and a
   * successful save never orphans the stored entry. Always pass it in edit
   * mode; it is optional only so isolated create-mode tests can omit it.
   */
  readonly announcementId?: string | undefined;
  /** When provided, renders a required widget picker (cross-widget create). */
  readonly widgetOptions?: readonly AnnouncementWidgetOption[] | undefined;
  /** Preselected picker value for creation deep links; must be one of widgetOptions. */
  readonly initialWidgetId?: string | undefined;
  /** Fixed widget name shown read-only when no picker is rendered. */
  readonly widgetLabel?: string | undefined;
  readonly feedType?: FeedWidgetType | undefined;
  readonly previewConfig?: WidgetConfig | undefined;
  /** Submit button label (e.g. "Publish announcement" / "Save changes"). */
  readonly submitLabel?: string;
  readonly busy?: boolean;
  readonly error?: string | null;
  /** Persists the values. The component does not close itself. */
  readonly onSubmit: (values: AnnouncementFormValues) => void | Promise<boolean>;
  readonly onCancel?: () => void;
  /**
   * When provided (edit mode), renders a destructive "Delete…" action in the
   * fixed action row with a two-step inline confirmation.
   */
  readonly onDelete?: (() => void) | undefined;
}

/** Derives the initial timing radio from existing values. */
function timingOf(initial: Partial<AnnouncementFormValues> | null | undefined): DraftTiming {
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

export function AnnouncementEditor({
  initial,
  draftAccountId,
  announcementId,
  widgetOptions,
  initialWidgetId,
  widgetLabel,
  feedType = 'announcement',
  previewConfig,
  submitLabel,
  busy = false,
  error,
  onSubmit,
  onCancel,
  onDelete,
}: AnnouncementEditorProps) {
  const ids = useId();
  const fieldId = (name: string) => `${ids}-${name}`;

  // --- Local draft persistence (mobile quick-publish safety) ---------------
  // The baseline is what the form opened with: initial values for an edit, or
  // empty/picker-default values for a create. A draft is only persisted while
  // the fields differ from it, and a stored draft that matches the baseline is
  // discarded silently — which is exactly what happens when reopening an edit
  // after a successful save, since the saved values become the new baseline.
  const [baseline] = useState<Required<AnnouncementDraftSnapshot>>(() => ({
    title: initial?.title ?? '',
    content: initial?.content ?? '',
    published: initial?.published ?? true,
    sortOrder: initial?.sortOrder ?? 0,
    widgetId: initial?.widgetId ?? initialWidgetId ?? widgetOptions?.[0]?.id ?? '',
    revision: initial?.revision ?? null,
    timing: timingOf(initial),
    startInput: isoToLocalDateTimeInput(initial?.startsAt ?? null),
    endsMode: initial?.endsAt ? 'auto' : 'manual',
    endInput: isoToDateInput(initial?.endsAt ?? null),
  }));

  // Keep the same storage key for the lifetime of this editor mount.
  const [draftKey] = useState(() => {
    if (!draftAccountId) return null;
    const prefix = `${DRAFT_KEY_PREFIX}:${encodeURIComponent(draftAccountId)}`;
    if (initial) {
      return `${prefix}:edit:${initial.widgetId ?? 'unknown'}:${announcementId ?? 'unknown'}`;
    }
    const scope = widgetOptions?.length ? 'picker' : initialWidgetId;
    return scope ? `${prefix}:create:${scope}` : null;
  });

  // Synchronous one-shot restore on mount: hydrate only when the stored draft
  // actually differs from the baseline (otherwise it is stale — drop it).
  const [restoredDraft] = useState(() => {
    const stored = loadDraft(draftKey);
    if (!stored) return null;
    if (snapshotsEqual(stored, baseline)) {
      clearDraft(draftKey);
      return null;
    }
    return stored;
  });
  const [draftRestored, setDraftRestored] = useState(restoredDraft !== null);

  const seed = restoredDraft ?? baseline;
  const [title, setTitle] = useState(seed.title);
  const [content, setContent] = useState(seed.content);
  const [widgetId, setWidgetId] = useState(seed.widgetId);
  const [timing, setTiming] = useState(seed.timing);
  const [startInput, setStartInput] = useState(seed.startInput);
  const [endsMode, setEndsMode] = useState(seed.endsMode);
  const [endInput, setEndInput] = useState(seed.endInput);
  const [draftRevision, setDraftRevision] = useState(seed.revision);
  const draftNeedsReview = draftRestored && draftRevision !== baseline.revision;
  const { sortOrder } = baseline;

  const published = timing !== 'draft';

  const currentSnapshot: AnnouncementDraftSnapshot = useMemo(
    () => ({
      title,
      content,
      published,
      sortOrder,
      widgetId,
      revision: draftRevision,
      timing,
      startInput,
      endsMode,
      endInput,
    }),
    [
      title,
      content,
      published,
      sortOrder,
      widgetId,
      draftRevision,
      timing,
      startInput,
      endsMode,
      endInput,
    ],
  );
  const dirty = !snapshotsEqual(currentSnapshot, baseline);

  // Persist continuously while dirty; revert-to-baseline clears the draft.
  useEffect(() => {
    if (dirty) saveDraft(draftKey, currentSnapshot);
    else clearDraft(draftKey);
  }, [dirty, draftKey, currentSnapshot]);

  // A host that reports an error after a synchronous submit can restore its draft.
  useEffect(() => {
    if (error && !busy && dirty) saveDraft(draftKey, currentSnapshot);
  }, [error, busy, dirty, draftKey, currentSnapshot]);

  /** Explicit draft discard: clear storage and reset the fields to baseline. */
  function handleDiscardDraft() {
    clearDraft(draftKey);
    setDraftRestored(false);
    setTitle(baseline.title);
    setContent(baseline.content);
    setWidgetId(baseline.widgetId);
    setTiming(baseline.timing);
    setStartInput(baseline.startInput);
    setEndsMode(baseline.endsMode);
    setEndInput(baseline.endInput);
    setDraftRevision(baseline.revision);
    setDeleteArmed(false);
  }

  const showPicker = Boolean(widgetOptions && widgetOptions.length > 0);
  const trimmedTitle = title.trim();
  const trimmedContent = content.trim();
  const textBytes = measureAnnouncementTextBytes(trimmedTitle, trimmedContent);
  const destination = widgetOptions?.find((option) => option.id === widgetId);
  const type = destination?.type ?? feedType;
  const copy = FEED_CONTENT[type];
  const editorLabel = `${copy.item.charAt(0).toUpperCase()}${copy.item.slice(1)} editor`;
  const expands = type !== 'announcement';
  const exceedsBudget = textBytes > MAX_PUBLIC_ANNOUNCEMENT_TEXT_BYTES;
  const tooLong = expands && exceedsBudget;
  const [showPreview, setShowPreview] = useState(false);
  const saveCopy = expands ? `Save ${copy.item}` : (submitLabel ?? 'Save announcement');

  // --- Scheduling derivation + validation ------------------------------------
  // The controls show dates and local minutes. Preserve exact saved instants
  // until the scheduling controls change, including a cutoff set by End now.
  let startsAtIso = initial?.startsAt ?? null;
  if (timing !== baseline.timing || startInput !== baseline.startInput) {
    startsAtIso = timing === 'schedule' ? localDateTimeInputToIso(startInput) : null;
  }
  let endsAtIso = initial?.endsAt ?? null;
  if (endsMode !== baseline.endsMode || endInput !== baseline.endInput) {
    endsAtIso = endsMode === 'auto' ? dateInputToEndOfDayIso(endInput) : null;
  }

  const startMissing = timing === 'schedule' && startsAtIso === null;
  const endMissing = endsMode === 'auto' && endsAtIso === null;
  // Inverted windows are rejected by the database CHECK/API — catch them here
  // with a plain-language inline error instead of a failed save round-trip.
  const windowInverted = Boolean(
    startsAtIso && endsAtIso && Date.parse(endsAtIso) <= Date.parse(startsAtIso),
  );

  // Submit is gated on required fields: title, content, a widget when the
  // picker renders, and a complete/consistent scheduling window.
  const valid = useMemo(
    () =>
      trimmedTitle.length > 0 &&
      trimmedContent.length > 0 &&
      (!showPicker || widgetId !== '') &&
      !startMissing &&
      !endMissing &&
      !windowInverted &&
      !tooLong,
    [
      trimmedTitle,
      trimmedContent,
      showPicker,
      widgetId,
      startMissing,
      endMissing,
      windowInverted,
      tooLong,
    ],
  );

  const [deleteArmed, setDeleteArmed] = useState(false);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!valid || busy || draftNeedsReview) return;
    const save = onSubmit({
      title: trimmedTitle,
      content: trimmedContent,
      published,
      startsAt: startsAtIso,
      endsAt: endsAtIso,
      sortOrder,
      ...(showPicker ? { widgetId } : {}),
    });
    if (!save) {
      clearDraft(draftKey);
      return;
    }
    void save.then((saved) => {
      if (!saved) return;
      const stored = loadDraft(draftKey);
      if (stored && stored.revision === draftRevision && snapshotsEqual(stored, currentSnapshot)) {
        clearDraft(draftKey);
      }
    });
  }

  // Widget context block: a required picker in the hub create flow, or the
  // fixed widget name as read-only context when no picker is rendered.
  let widgetFieldNode: ReactNode = null;
  if (showPicker) {
    widgetFieldNode = (
      <div className={fieldClass}>
        <label htmlFor={fieldId('widget')}>Widget</label>
        <Select
          id={fieldId('widget')}
          value={widgetId}
          disabled={busy}
          onChange={(e) => setWidgetId(e.target.value)}
        >
          {widgetOptions?.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </Select>
      </div>
    );
  } else if (widgetLabel) {
    widgetFieldNode = (
      <p className="text-caption text-muted">
        Widget: <strong>{widgetLabel}</strong>
      </p>
    );
  }

  // Destructive delete action (edit mode only) with two-step inline confirm.
  let deleteActionNode: ReactNode = null;
  if (onDelete && deleteArmed) {
    deleteActionNode = (
      <span className="ml-auto flex items-center gap-2">
        <span className="text-micro font-semibold text-danger">Delete this?</span>
        <button
          type="button"
          className="cursor-pointer text-caption font-semibold text-danger underline"
          disabled={busy}
          onClick={() => {
            clearDraft(draftKey);
            onDelete();
          }}
        >
          Yes, delete
        </button>
        <button
          type="button"
          className="cursor-pointer text-caption font-semibold text-foreground underline"
          disabled={busy}
          onClick={() => setDeleteArmed(false)}
        >
          Keep
        </button>
      </span>
    );
  } else if (onDelete) {
    deleteActionNode = (
      <button
        type="button"
        className="ml-auto cursor-pointer text-caption font-semibold text-danger"
        disabled={busy}
        onClick={() => setDeleteArmed(true)}
      >
        Delete…
      </button>
    );
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit} aria-label={editorLabel}>
      {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}

      {draftRestored ? (
        <StatusMessage tone="info">
          <span className="flex-1">
            {draftNeedsReview
              ? 'This entry changed since you saved this draft. Review the draft before using it.'
              : 'Unsaved draft restored.'}
          </span>
          {draftNeedsReview ? (
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => setDraftRevision(baseline.revision)}
            >
              Use draft values
            </Button>
          ) : null}
          <button
            type="button"
            className="shrink-0 cursor-pointer font-semibold underline"
            disabled={busy}
            onClick={handleDiscardDraft}
          >
            Discard draft
          </button>
        </StatusMessage>
      ) : null}

      {widgetFieldNode}

      <div className={fieldClass}>
        <label htmlFor={fieldId('title')}>{copy.title}</label>
        <Input
          id={fieldId('title')}
          type="text"
          value={title}
          required
          disabled={busy}
          placeholder={expands ? undefined : 'e.g. Holiday sale: 25% off everything'}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div className={fieldClass}>
        <label htmlFor={fieldId('content')}>{copy.body}</label>
        <Textarea
          id={fieldId('content')}
          className={cn('resize-y', expands ? 'min-h-48' : 'min-h-30')}
          value={content}
          required
          rows={4}
          disabled={busy}
          placeholder={expands ? undefined : 'Write your announcement…'}
          onChange={(e) => setContent(e.target.value)}
        />
        {!expands ? (
          <p className="m-0 text-micro text-muted">
            Shown under the title. Keep it short — a sentence or two.
          </p>
        ) : null}
        {exceedsBudget ? (
          <p className="m-0 text-micro text-danger" role="status" aria-live="polite">
            {expands
              ? 'Shorten the title or body so the full text fits in the widget.'
              : 'The public widget will shorten this text to fit. Your saved announcement remains unchanged.'}
          </p>
        ) : null}
      </div>

      {expands && (
        <div className="grid justify-items-start gap-2">
          <Button
            type="button"
            variant="secondary"
            aria-expanded={showPreview}
            onClick={() => setShowPreview(!showPreview)}
          >
            {showPreview ? 'Hide preview' : `Preview ${copy.item}`}
          </Button>
          {showPreview && (
            <iframe
              className="h-52 w-full rounded-card border border-border bg-canvas"
              title={`Preview ${copy.item}`}
              sandbox="allow-scripts"
              srcDoc={buildPreviewDocument(
                previewConfig ?? destination?.config ?? defaultWidgetConfig(),
                [{ title: trimmedTitle, content: trimmedContent }],
                type,
                { openEntries: true },
              )}
            />
          )}
        </div>
      )}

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
                  onChange={() => setTiming(option.value)}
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
            onChange={(e) => setStartInput(e.target.value)}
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
            onChange={() => setEndsMode('manual')}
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
            onChange={() => setEndsMode('auto')}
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
            onChange={(e) => setEndInput(e.target.value)}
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

      {/*
       * Fixed action row: sticky-bottom inside the sheet's scrolling body so
       * Save stays reachable over the phone keyboard and on long forms.
       */}
      <div
        className="
          sticky bottom-0 mt-2 flex items-center gap-2 border-t border-border bg-surface pt-3 pb-1
        "
      >
        <Button type="submit" disabled={!valid || busy || draftNeedsReview}>
          {busy ? 'Saving…' : saveCopy}
        </Button>
        {onCancel ? (
          <Button variant="secondary" type="button" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        {deleteActionNode}
      </div>
    </form>
  );
}
