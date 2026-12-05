/**
 * Reusable announcement editor shell (WP-08).
 *
 * This is the single editor surface reused by BOTH the cross-widget Content hub
 * and the widget-detail Content tab. It is presentational: validation lives here,
 * but persistence is injected via `onSubmit` so the component stays testable and
 * free of data-access concerns.
 *
 * Phase 1 scope (see `plans/phase-1-ui-pages.md`): Title + Content
 * are required; Published and Sort order are optional controls backed by columns
 * the schema already has. There is intentionally NO server-side draft,
 * scheduling, or revision UI — but in-progress values ARE persisted locally
 * (see `announcementDrafts.ts`) so an accidental close never loses them.
 *
 * Widget selection is editor-optional:
 *   - Pass `widgetOptions` (hub "create") to render a required widget picker;
 *     the chosen id is returned in the submitted values.
 *   - Pass `widgetLabel` (widget tab, or any edit) to show the fixed widget as
 *     read-only context with no picker.
 */
import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { Button, Input, Select, StatusMessage, Textarea } from '@announceit/ui';
import {
  DRAFT_KEY_PREFIX,
  clearDraft,
  loadDraft,
  saveDraft,
  snapshotsEqual,
  type AnnouncementDraftSnapshot,
} from './announcementDrafts.js';

/** Shared field stack + label spacing inside the editor form. */
const fieldClass = 'flex flex-col gap-2';

/** Values produced by the editor on submit. */
export interface AnnouncementFormValues {
  readonly title: string;
  readonly content: string;
  readonly published: boolean;
  readonly sortOrder: number;
  /** Present only when the editor rendered a widget picker (hub create flow). */
  readonly widgetId?: string;
}

/** A selectable widget for the picker (id + display name). */
export interface AnnouncementWidgetOption {
  readonly id: string;
  readonly name: string;
}

export interface AnnouncementEditorProps {
  /** Existing values for edit mode; omit/null for a fresh create form. */
  readonly initial?: Partial<AnnouncementFormValues> | null | undefined;
  /**
   * Stable id of the announcement being edited. Edit drafts are keyed by this
   * id so two announcements with identical content never share a draft and a
   * successful save never orphans the stored entry. Always pass it in edit
   * mode; it is optional only so isolated create-mode tests can omit it.
   */
  readonly announcementId?: string | undefined;
  /** When provided, renders a required widget picker (cross-widget create). */
  readonly widgetOptions?: readonly AnnouncementWidgetOption[] | undefined;
  /** Fixed widget name shown read-only when no picker is rendered. */
  readonly widgetLabel?: string | undefined;
  /** Submit button label (e.g. "Publish announcement" / "Save changes"). */
  readonly submitLabel?: string;
  readonly busy?: boolean;
  readonly error?: string | null;
  /** Persists the values. The component does not close itself. */
  readonly onSubmit: (values: AnnouncementFormValues) => void;
  readonly onCancel?: () => void;
}

export function AnnouncementEditor({
  initial,
  announcementId,
  widgetOptions,
  widgetLabel,
  submitLabel = 'Save announcement',
  busy = false,
  error,
  onSubmit,
  onCancel,
}: AnnouncementEditorProps) {
  const ids = useId();
  const fieldId = (name: string) => `${ids}-${name}`;

  // --- Local draft persistence (mobile quick-publish safety) ---------------
  // The baseline is what the form opened with: initial values for an edit, or
  // empty/picker-default values for a create. A draft is only persisted while
  // the fields differ from it, and a stored draft that matches the baseline is
  // discarded silently — which is exactly what happens when reopening an edit
  // after a successful save, since the saved values become the new baseline.
  const [baseline] = useState<AnnouncementDraftSnapshot>(() => ({
    title: initial?.title ?? '',
    content: initial?.content ?? '',
    published: initial?.published ?? true,
    sortOrder: initial?.sortOrder ?? 0,
    widgetId: initial?.widgetId ?? widgetOptions?.[0]?.id ?? '',
  }));

  // The draft key never changes for the lifetime of one editor mount: edit
  // drafts are scoped per widget + per announcement id, so identical content
  // on two announcements cannot collide and a successful save (which changes
  // the initial values) never strands the stored draft; create drafts are
  // scoped per widget context so they cannot leak across widgets.
  const [draftKey] = useState(() => {
    if (initial) {
      return `${DRAFT_KEY_PREFIX}:edit:${initial.widgetId ?? 'unknown'}:${announcementId ?? 'unknown'}`;
    }
    const scope = widgetOptions && widgetOptions.length > 0 ? 'picker' : (widgetLabel ?? 'unknown');
    return `${DRAFT_KEY_PREFIX}:create:${scope}`;
  });

  // Synchronous one-shot restore on mount: hydrate only when the stored draft
  // actually differs from the baseline (otherwise it is stale — drop it).
  const [restoredDraft] = useState<AnnouncementDraftSnapshot | null>(() => {
    const stored = loadDraft(draftKey);
    if (!stored) return null;
    if (snapshotsEqual(stored, baseline)) {
      clearDraft(draftKey);
      return null;
    }
    return stored;
  });
  const [draftRestored, setDraftRestored] = useState(restoredDraft !== null);

  const [title, setTitle] = useState(restoredDraft?.title ?? initial?.title ?? '');
  const [content, setContent] = useState(restoredDraft?.content ?? initial?.content ?? '');
  const [published, setPublished] = useState(
    restoredDraft?.published ?? initial?.published ?? true,
  );
  const [sortOrder, setSortOrder] = useState(restoredDraft?.sortOrder ?? initial?.sortOrder ?? 0);
  const [widgetId, setWidgetId] = useState(
    restoredDraft?.widgetId ?? initial?.widgetId ?? widgetOptions?.[0]?.id ?? '',
  );

  const currentSnapshot: AnnouncementDraftSnapshot = useMemo(
    () => ({ title, content, published, sortOrder, widgetId }),
    [title, content, published, sortOrder, widgetId],
  );
  const dirty = !snapshotsEqual(currentSnapshot, baseline);

  // Persist continuously while dirty; revert-to-baseline clears the draft.
  useEffect(() => {
    if (dirty) saveDraft(draftKey, currentSnapshot);
    else clearDraft(draftKey);
  }, [dirty, draftKey, currentSnapshot]);

  // A failed save keeps the dialog open: the optimistic submit-time clear must
  // be undone so the unsaved work survives a later accidental close.
  useEffect(() => {
    if (error && !busy && dirty) saveDraft(draftKey, currentSnapshot);
  }, [error, busy, dirty, draftKey, currentSnapshot]);

  /** Explicit draft discard: clear storage and reset the fields to baseline. */
  function handleDiscardDraft() {
    clearDraft(draftKey);
    setDraftRestored(false);
    setTitle(baseline.title);
    setContent(baseline.content);
    setPublished(baseline.published);
    setSortOrder(baseline.sortOrder);
    setWidgetId(baseline.widgetId);
  }

  const showPicker = Boolean(widgetOptions && widgetOptions.length > 0);
  const trimmedTitle = title.trim();
  const trimmedContent = content.trim();

  // Submit is gated on required fields: title, content, and (when shown) a widget.
  const valid = useMemo(
    () => trimmedTitle.length > 0 && trimmedContent.length > 0 && (!showPicker || widgetId !== ''),
    [trimmedTitle, trimmedContent, showPicker, widgetId],
  );

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    // Optimistically clear the draft: on success the editor unmounts with no
    // further chance to clean up. If the save fails, the error effect above
    // re-persists the still-visible values so nothing is lost.
    clearDraft(draftKey);
    onSubmit({
      title: trimmedTitle,
      content: trimmedContent,
      published,
      sortOrder,
      ...(showPicker ? { widgetId } : {}),
    });
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={handleSubmit} aria-label="Announcement editor">
      {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}

      {draftRestored ? (
        <StatusMessage tone="info">
          <span className="flex-1">Unsaved draft restored.</span>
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

      {showPicker ? (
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
      ) : widgetLabel ? (
        <p className="text-caption text-muted">
          Widget: <strong>{widgetLabel}</strong>
        </p>
      ) : null}

      <div className={fieldClass}>
        <label htmlFor={fieldId('title')}>Title</label>
        <Input
          id={fieldId('title')}
          type="text"
          value={title}
          required
          disabled={busy}
          placeholder="e.g. We just shipped dark mode"
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div className={fieldClass}>
        <label htmlFor={fieldId('content')}>Content</label>
        <Textarea
          id={fieldId('content')}
          className="min-h-30 resize-y"
          value={content}
          required
          rows={6}
          disabled={busy}
          placeholder="Write your announcement…"
          onChange={(e) => setContent(e.target.value)}
        />
      </div>

      {/* Side-by-side publish toggle + sort order on wider screens (mobile-first). */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <label className="flex items-center gap-2 text-caption" htmlFor={fieldId('published')}>
          <input
            id={fieldId('published')}
            type="checkbox"
            checked={published}
            disabled={busy}
            onChange={(e) => setPublished(e.target.checked)}
          />
          <span>Published (visible in the embedded widget)</span>
        </label>

        <div className={fieldClass}>
          <label htmlFor={fieldId('sort')}>Sort order</label>
          <Input
            id={fieldId('sort')}
            className="w-24"
            type="number"
            value={sortOrder}
            disabled={busy}
            onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
          />
        </div>
      </div>

      <div className="flex justify-end gap-3">
        {onCancel ? (
          <Button variant="secondary" type="button" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" disabled={!valid || busy}>
          {busy ? 'Saving…' : submitLabel}
        </Button>
      </div>
    </form>
  );
}
