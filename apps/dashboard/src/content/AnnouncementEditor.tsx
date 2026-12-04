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
 * the schema already has. There is intentionally NO draft, scheduling, or
 * revision UI.
 *
 * Widget selection is editor-optional:
 *   - Pass `widgetOptions` (hub "create") to render a required widget picker;
 *     the chosen id is returned in the submitted values.
 *   - Pass `widgetLabel` (widget tab, or any edit) to show the fixed widget as
 *     read-only context with no picker.
 */
import { useId, useMemo, useState, type FormEvent } from 'react';
import { Button, Input, Select, StatusMessage, Textarea } from '@announceit/ui';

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

  const [title, setTitle] = useState(initial?.title ?? '');
  const [content, setContent] = useState(initial?.content ?? '');
  const [published, setPublished] = useState(initial?.published ?? true);
  const [sortOrder, setSortOrder] = useState(initial?.sortOrder ?? 0);
  const [widgetId, setWidgetId] = useState(initial?.widgetId ?? widgetOptions?.[0]?.id ?? '');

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
