import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  CALLOUT_LIMITS,
  EMPTY_CALLOUT,
  parseCalloutContent,
  type CalloutContent,
  type Widget,
} from '@announceit/types';
import { Button, Input, StatusMessage, Textarea } from '@announceit/ui';
import { api } from '../../api/client.js';
import { buildPreviewDocument } from '../../widgets/designer/preview.js';

const FIELDS = [
  { name: 'heading', label: 'Heading' },
  { name: 'body', label: 'Message' },
  { name: 'linkLabel', label: 'Link label (optional)' },
  { name: 'linkUrl', label: 'Link URL (optional)' },
] as const;

export function CalloutSection({
  widget,
  canEdit,
  showSetup,
  onSave,
}: {
  readonly widget: Widget;
  readonly canEdit: boolean;
  readonly showSetup: boolean;
  readonly onSave: (widget: Widget) => void;
}) {
  const savedContent = widget.config.callout ?? EMPTY_CALLOUT;
  const [draft, setDraft] = useState(savedContent);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const changed = FIELDS.some(({ name }) => savedContent[name] !== draft[name]);
  const submitLabel = widget.status === 'active' ? 'Publish changes' : 'Save changes';

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = parseCalloutContent(draft);
    if (!content) {
      setError('Enter both a link label and a valid HTTP or HTTPS URL, or clear both fields.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const update = await api.patch<Pick<Widget, 'config' | 'updatedAt'>>(
        `/widgets/${encodeURIComponent(widget.id)}/callout`,
        content,
      );
      setDraft(update.config.callout ?? EMPTY_CALLOUT);
      onSave({ ...widget, ...update });
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save the Callout.');
    } finally {
      setBusy(false);
    }
  }

  function edit(name: keyof CalloutContent, value: string) {
    setDraft((current) => ({ ...current, [name]: value }));
    setSaved(false);
    setError(null);
  }

  const preview = buildPreviewDocument(
    { ...widget.config, callout: canEdit ? draft : savedContent },
    [],
    'callout',
  );

  return (
    <section className="mt-6 grid gap-6 lg:grid-cols-widget-body" aria-labelledby="callout-content">
      <div className="min-w-0">
        <h2 id="callout-content" className="mb-4 text-title font-semibold">
          Callout content
        </h2>
        {canEdit ? (
          <form className="space-y-4" onSubmit={(event) => void save(event)}>
            {FIELDS.map(({ name, label }) => {
              const props = {
                id: `callout-${name}`,
                value: draft[name],
                maxLength: CALLOUT_LIMITS[name],
                disabled: busy,
              };
              return (
                <div key={name} className="grid gap-1.5">
                  <label htmlFor={props.id}>{label}</label>
                  {name === 'body' ? (
                    <Textarea
                      {...props}
                      rows={4}
                      onChange={(event) => edit(name, event.target.value)}
                    />
                  ) : (
                    <Input
                      {...props}
                      type={name === 'linkUrl' ? 'url' : 'text'}
                      onChange={(event) => edit(name, event.target.value)}
                    />
                  )}
                </div>
              );
            })}
            {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}
            {saved ? <StatusMessage tone="success">Callout saved.</StatusMessage> : null}
            <Button type="submit" disabled={busy || !changed}>
              {busy ? 'Saving…' : submitLabel}
            </Button>
          </form>
        ) : null}
        {showSetup ? (
          <Link
            to={`/widgets/${widget.id}/setup`}
            className="mt-4 inline-block text-primary underline"
          >
            Set up your embed
          </Link>
        ) : null}
      </div>
      <iframe
        className="h-56 w-full rounded-card border border-border bg-canvas"
        title="Callout preview"
        sandbox=""
        srcDoc={preview}
      />
    </section>
  );
}
