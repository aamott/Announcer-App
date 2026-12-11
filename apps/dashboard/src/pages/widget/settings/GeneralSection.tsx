/**
 * General settings section (plan:widget-settings-page): widget name, items
 * shown at once (`maxItems`), and the restricted-state message — the ONLY
 * home for these fields now that the designer is design-only.
 *
 * Presentational: dirty tracking is local, persistence is delegated through
 * callbacks so the page body owns the typed mutation paths. The allowed-
 * websites control is deliberately ABSENT: the domain-allowlist backend and
 * types do not exist yet (`plan:domain-allowlist`), and the spec forbids
 * rendering a dead control.
 *
 * `maxItems` is a capped choice list because the runtime honors any positive
 * integer but the product offers curated values; a non-standard persisted
 * value is surfaced as its own option rather than silently rewritten.
 */
import { useEffect, useState } from 'react';
import type { Widget, WidgetConfig } from '@announceit/types';
import { Button, Input, Select, StatusMessage, Textarea, cn, cardVariants } from '@announceit/ui';

/** Curated cap choices for "items shown at once"; `null` means unbounded. */
const STANDARD_MAX_ITEMS: readonly number[] = [3, 5, 10, 15, 20];

/** Select encoding: the empty string represents unbounded (`null`). */
const UNBOUNDED = '';

export type WidgetSettingsPatch = Partial<Pick<WidgetConfig, 'maxItems' | 'restrictedMessage'>>;

export interface GeneralSectionProps {
  readonly widget: Widget;
  /** Owners + editors may edit; other roles get a read-only explanation. */
  readonly canEdit: boolean;
  readonly busy: boolean;
  readonly error: string | null;
  readonly notice: string | null;
  readonly onRename: (name: string) => void;
  readonly onSaveConfig: (patch: WidgetSettingsPatch) => void;
}

export function GeneralSection({
  widget,
  canEdit,
  busy,
  error,
  notice,
  onRename,
  onSaveConfig,
}: GeneralSectionProps) {
  const [name, setName] = useState(widget.name);
  const [maxItemsKey, setMaxItemsKey] = useState(String(widget.config.maxItems ?? UNBOUNDED));
  const [restrictedMessage, setRestrictedMessage] = useState(widget.config.restrictedMessage ?? '');

  // Resync the draft when the persisted widget changes (successful save or
  // reload). Failed mutations never touch the widget object, so dirty state
  // and the user's input survive errors — including on small screens where
  // the feedback sits directly above the fields.
  useEffect(() => setName(widget.name), [widget.name]);
  useEffect(
    () => setMaxItemsKey(String(widget.config.maxItems ?? UNBOUNDED)),
    [widget.config.maxItems],
  );
  useEffect(
    () => setRestrictedMessage(widget.config.restrictedMessage ?? ''),
    [widget.config.restrictedMessage],
  );

  const trimmedName = name.trim();
  const nameUnchanged = trimmedName === widget.name;

  const persistedMaxItemsKey = String(widget.config.maxItems ?? UNBOUNDED);
  const persistedRestrictedMessage = widget.config.restrictedMessage ?? '';
  const capChanged = maxItemsKey !== persistedMaxItemsKey;
  const messageChanged = restrictedMessage !== persistedRestrictedMessage;

  // A persisted cap outside the curated list still round-trips honestly.
  const maxItemsOptions: readonly number[] =
    // Rows persisted before `maxItems` entered the config contract can still
    // have it absent at runtime; only real numbers become custom options.
    typeof widget.config.maxItems === 'number' &&
    !STANDARD_MAX_ITEMS.includes(widget.config.maxItems)
      ? [...STANDARD_MAX_ITEMS, widget.config.maxItems].sort((a, b) => a - b)
      : STANDARD_MAX_ITEMS;

  /** Sends only the settings the user edited. */
  function saveConfig(): void {
    onSaveConfig({
      ...(capChanged && {
        maxItems: maxItemsKey === UNBOUNDED ? null : Number.parseInt(maxItemsKey, 10),
      }),
      ...(messageChanged && { restrictedMessage: restrictedMessage.trim() || null }),
    });
  }

  function discardConfig(): void {
    setMaxItemsKey(persistedMaxItemsKey);
    setRestrictedMessage(persistedRestrictedMessage);
  }

  return (
    <section className={cn(cardVariants(), 'shadow-card md:p-5')} aria-label="General">
      <h2 className="m-0 text-title font-semibold text-foreground">General</h2>

      {notice ? (
        <div className="mt-3">
          <StatusMessage tone="success">{notice}</StatusMessage>
        </div>
      ) : null}
      {error ? (
        <div className="mt-3">
          <StatusMessage tone="error">{error}</StatusMessage>
        </div>
      ) : null}
      {!canEdit ? (
        <p className="m-0 mt-3 text-caption text-muted">
          Your role can view but not change these settings.
        </p>
      ) : null}

      <div className="mt-4">
        <label className="block text-caption font-semibold text-foreground" htmlFor="widget-name">
          Widget name
        </label>
        <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
          <Input
            id="widget-name"
            type="text"
            className="min-w-0 flex-1"
            value={name}
            disabled={!canEdit || busy}
            onChange={(e) => setName(e.target.value)}
          />
          {canEdit ? (
            <Button
              className="sm:self-stretch"
              disabled={busy || trimmedName.length === 0 || nameUnchanged}
              onClick={() => onRename(trimmedName)}
            >
              {busy ? 'Saving…' : 'Save name'}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-4">
        <label className="block text-caption font-semibold text-foreground" htmlFor="max-items">
          Items shown at once
        </label>
        <div className="mt-1.5">
          <Select
            id="max-items"
            className="w-full max-w-48"
            value={maxItemsKey}
            disabled={!canEdit || busy}
            onChange={(e) => setMaxItemsKey(e.target.value)}
          >
            <option value={UNBOUNDED}>Unlimited</option>
            {maxItemsOptions.map((option) => (
              <option key={option} value={String(option)}>
                {option}
              </option>
            ))}
          </Select>
        </div>
        <p className="m-0 mt-1 text-micro text-muted">
          The only home for this cap — it is deliberately not duplicated in the designer.
        </p>
      </div>

      <div className="mt-4">
        <label
          className="block text-caption font-semibold text-foreground"
          htmlFor="restricted-message"
        >
          Restricted message
        </label>
        <div className="mt-1.5">
          <Textarea
            id="restricted-message"
            rows={2}
            className="w-full"
            value={restrictedMessage}
            disabled={!canEdit || busy}
            onChange={(e) => setRestrictedMessage(e.target.value)}
          />
        </div>
        <p className="m-0 mt-1 text-micro text-muted">
          Shown to visitors if usage is paused at a view or spending cap. Leave empty to render
          nothing.
        </p>
      </div>

      {canEdit && (capChanged || messageChanged) ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button disabled={busy} onClick={saveConfig}>
            {busy ? 'Saving…' : 'Save configuration'}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={discardConfig}>
            Discard
          </Button>
          <span className="text-micro text-muted">Unsaved changes</span>
        </div>
      ) : null}
    </section>
  );
}
