/**
 * General widget settings: name, restricted-state message, approved websites,
 * and a read-only layout-count summary that deep-links to the Designer.
 *
 * Presentational: dirty tracking is local, persistence is delegated through
 * callbacks so the page body owns the typed mutation paths. Approved websites
 * are owner-editable and use the shared domain normalizer.
 *
 * Legacy invalid caps display the runtime default without rewriting stored
 * config until the user saves.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MAX_APPROVED_EMBED_DOMAINS,
  normalizeEmbedDomain,
  resolveWidgetPresentation,
  FEED_CONTENT,
  isFeedWidgetType,
  type Widget,
  type WidgetConfig,
} from '@announceit/types';
import { Button, Input, StatusMessage, Textarea, cn, cardVariants } from '@announceit/ui';

export type WidgetSettingsPatch = Partial<
  Pick<WidgetConfig, 'allowedDomains' | 'restrictedMessage'>
>;

export interface GeneralSectionProps {
  readonly widget: Widget;
  /** Owners + editors may edit; other roles get a read-only explanation. */
  readonly canEdit: boolean;
  /** Only widget owners can change approved website hosts. */
  readonly canEditDomains: boolean;
  readonly busy: boolean;
  readonly error: string | null;
  readonly notice: string | null;
  readonly onRename: (name: string) => void;
  readonly onSaveConfig: (patch: WidgetSettingsPatch) => void;
}

export function GeneralSection({
  widget,
  canEdit,
  canEditDomains,
  busy,
  error,
  notice,
  onRename,
  onSaveConfig,
}: GeneralSectionProps) {
  const [name, setName] = useState(widget.name);
  const [restrictedMessage, setRestrictedMessage] = useState(widget.config.restrictedMessage ?? '');
  const [approvedWebsites, setApprovedWebsites] = useState(
    (widget.config.allowedDomains ?? []).join('\n'),
  );

  // Resync the draft when the persisted widget changes (successful save or
  // reload). Failed mutations never touch the widget object, so dirty state
  // and the user's input survive errors — including on small screens where
  // the feedback sits directly above the fields.
  useEffect(() => setName(widget.name), [widget.name]);
  useEffect(
    () => setRestrictedMessage(widget.config.restrictedMessage ?? ''),
    [widget.config.restrictedMessage],
  );
  useEffect(
    () => setApprovedWebsites((widget.config.allowedDomains ?? []).join('\n')),
    [widget.config.allowedDomains],
  );

  const trimmedName = name.trim();
  const nameUnchanged = trimmedName === widget.name;

  const persistedRestrictedMessage = widget.config.restrictedMessage ?? '';
  const persistedDomains = widget.config.allowedDomains ?? [];
  const messageChanged = restrictedMessage !== persistedRestrictedMessage;
  const websiteEntries = approvedWebsites
    .split(/[\n,]/)
    .map((entry) => entry.trim())
    .filter(Boolean);
  const normalizedEntries = websiteEntries.map((entry) => ({
    entry,
    domain: normalizeEmbedDomain(entry),
  }));
  const invalidWebsites = normalizedEntries
    .filter(({ domain }) => domain === null)
    .map(({ entry }) => entry);
  const approvedDomains = [
    ...new Set(normalizedEntries.map(({ domain }) => domain).filter((domain) => domain !== null)),
  ];
  const tooManyWebsites = approvedDomains.length > MAX_APPROVED_EMBED_DOMAINS;
  const websitesChanged =
    invalidWebsites.length > 0 ||
    tooManyWebsites ||
    approvedDomains.length !== persistedDomains.length ||
    approvedDomains.some((domain, index) => domain !== persistedDomains[index]);
  const domainLimitError = tooManyWebsites
    ? `Approve no more than ${MAX_APPROVED_EMBED_DOMAINS} websites.`
    : null;
  const domainValidationError = invalidWebsites.length
    ? `Invalid website entries (${invalidWebsites.join(', ')}).`
    : domainLimitError;
  const presentation = resolveWidgetPresentation(widget.config, widget.type);

  /** Sends only the settings the user edited. */
  function saveConfig(): void {
    onSaveConfig({
      ...(messageChanged && { restrictedMessage: restrictedMessage.trim() || null }),
      ...(canEditDomains && websitesChanged && { allowedDomains: approvedDomains }),
    });
  }

  function discardConfig(): void {
    setRestrictedMessage(persistedRestrictedMessage);
    setApprovedWebsites(persistedDomains.join('\n'));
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

      {isFeedWidgetType(widget.type) ? (
        <div
          className="mt-4 rounded-card border border-border bg-canvas p-3"
          role="group"
          aria-label="Item count"
        >
          <h3 className="m-0 text-caption font-semibold text-foreground">
            {FEED_CONTENT[widget.type].list} count
          </h3>
          <dl className="m-0 mt-2 grid gap-1 text-caption">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Include up to</dt>
              <dd className="m-0 font-semibold text-foreground">{presentation.includeUpTo}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted">Visible at once</dt>
              <dd className="m-0 font-semibold text-foreground">
                {presentation.usesVisibleCount ? presentation.visibleAtOnce : 'All included'}
              </dd>
            </div>
          </dl>
          <p className="m-0 mt-2 text-micro text-muted">
            Count is layout-dependent and is edited in the Designer. Browsing never fetches
            additional items.
          </p>
          <Link
            className="
              mt-2 inline-block text-caption font-semibold text-primary underline underline-offset-2
            "
            to={`/widgets/${widget.id}/design`}
          >
            Change in Designer
          </Link>
        </div>
      ) : null}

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

      <div className="mt-4">
        <label
          className="block text-caption font-semibold text-foreground"
          htmlFor="approved-websites"
        >
          Approved websites
        </label>
        <div className="mt-1.5">
          <Textarea
            id="approved-websites"
            rows={4}
            maxLength={8192}
            className="w-full"
            value={approvedWebsites}
            disabled={!canEditDomains || busy}
            aria-invalid={canEditDomains && domainValidationError !== null}
            aria-describedby={
              canEditDomains && domainValidationError
                ? 'approved-websites-help approved-websites-error'
                : 'approved-websites-help'
            }
            onChange={(event) => setApprovedWebsites(event.target.value)}
          />
        </div>
        <p id="approved-websites-help" className="m-0 mt-1 text-micro text-muted">
          One domain per line or comma. Website URLs are normalized to their exact host. Up to{' '}
          {MAX_APPROVED_EMBED_DOMAINS} websites.
        </p>
        <p className="m-0 mt-1 text-micro text-muted">
          On unapproved websites or requests without a website origin, the embed shows a generic
          notice with no widget content. Ask the widget owner to approve the domain or remove the
          embed. With no websites listed, this widget is open and can serve within included views.
          Direct scripts can forge website headers.
        </p>
        {!canEditDomains ? (
          <p className="m-0 mt-1 text-micro text-muted">
            Only the widget owner can edit this list.
          </p>
        ) : null}
        {canEditDomains && domainValidationError ? (
          <p
            id="approved-websites-error"
            className="m-0 mt-1 text-caption text-danger"
            role="alert"
          >
            {domainValidationError}
          </p>
        ) : null}
      </div>

      {canEdit && (messageChanged || (canEditDomains && websitesChanged)) ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            disabled={busy || (canEditDomains && domainValidationError !== null)}
            onClick={saveConfig}
          >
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
