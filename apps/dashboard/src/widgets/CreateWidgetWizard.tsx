/**
 * Four-step widget creation wizard (WP-07).
 *
 *   1. Type      — choose a widget type. Announcement is the only Phase 1 option,
 *                  but the step is data-driven so future types drop in cleanly.
 *   2. Name      — name the widget.
 *   3. Appearance— a sensible default theme is applied now; full design happens
 *                  afterward in the widget's Design tab (designer, WP-16).
 *   4. Embed     — shown after the widget is persisted; the copy-paste snippet.
 *
 * Presentational + self-contained: data orchestration (the actual insert and
 * per-tier cap check) is injected via props so the wizard stays testable. When
 * `canCreate` is false the account is at its tier widget cap and creation is
 * blocked with an explanation.
 */
import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Widget, WidgetType } from '@announceit/types';
import { Button, Dialog, Input, StatusMessage } from '@announceit/ui';
import { EmbedCode } from './EmbedCode.js';
import { EmbedInstallGuide } from './EmbedInstallGuide.js';
import { EmbedVerificationStatus } from './EmbedVerificationStatus.js';
import { useEmbedProgress } from './useEmbedProgress.js';

/** Selectable widget types. Phase 1 exposes only `announcement` (others deferred). */
interface WidgetTypeOption {
  readonly type: WidgetType;
  readonly label: string;
  readonly description: string;
}

const WIDGET_TYPE_OPTIONS: readonly WidgetTypeOption[] = [
  {
    type: 'announcement',
    label: 'Announcement',
    description: 'Show a feed of announcements, updates, and news on your site.',
  },
];

export interface CreateWidgetWizardProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  /** Persists the widget and resolves with the created row. */
  readonly onCreate: (input: { name: string; type: WidgetType }) => Promise<Widget>;
  /** Called once after a successful create (e.g. to refresh the list). */
  readonly onCreated?: (widget: Widget) => void;
  /** False when the account is at its per-tier widget cap. */
  readonly canCreate: boolean;
  /** Explanation shown when `canCreate` is false. */
  readonly capMessage?: string;
}

type Step = 1 | 2 | 3 | 4;

const STEP_TITLES: Record<Step, string> = {
  1: 'Choose a widget type',
  2: 'Name your widget',
  3: 'Customize appearance',
  4: 'Embed your widget',
};

export function CreateWidgetWizard({
  isOpen,
  onClose,
  onCreate,
  onCreated,
  canCreate,
  capMessage,
}: CreateWidgetWizardProps) {
  const titleId = useId();
  const [step, setStep] = useState<Step>(1);
  const [type, setType] = useState<WidgetType>('announcement');
  const [name, setName] = useState('');
  const [created, setCreated] = useState<Widget | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { markCopied } = useEmbedProgress();

  if (!isOpen) return null;

  const trimmedName = name.trim();

  function close() {
    // Reset so the next open starts clean.
    setStep(1);
    setType('announcement');
    setName('');
    setCreated(null);
    setError(null);
    setSubmitting(false);
    onClose();
  }

  async function handleCreate() {
    setSubmitting(true);
    setError(null);
    try {
      const widget = await onCreate({ name: trimmedName, type });
      setCreated(widget);
      onCreated?.(widget);
      setStep(4);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create widget.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog labelledBy={titleId} onOverlayClick={close}>
      <header className="flex flex-col gap-1">
        <p className="text-caption text-muted">Step {step} of 4</p>
        <h2 id={titleId} className="text-heading">
          {STEP_TITLES[step]}
        </h2>
      </header>

      {!canCreate && step !== 4 ? (
        <StatusMessage tone="warning">
          {capMessage ?? 'You have reached your plan’s widget limit.'}
        </StatusMessage>
      ) : null}
      {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}

      <div className="flex flex-col gap-4">
        {step === 1 ? (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 font-semibold">Widget type</legend>
            {WIDGET_TYPE_OPTIONS.map((option) => (
              <label
                key={option.type}
                className="
                  flex cursor-pointer items-start gap-3 rounded-card border border-border p-3
                "
              >
                <input
                  type="radio"
                  name="widget-type"
                  value={option.type}
                  checked={type === option.type}
                  onChange={() => setType(option.type)}
                  className="mt-1 shrink-0"
                />
                <span className="flex flex-col gap-1">
                  <strong>{option.label}</strong>
                  <span className="text-caption text-muted">{option.description}</span>
                </span>
              </label>
            ))}
          </fieldset>
        ) : null}

        {step === 2 ? (
          <div className="flex flex-col gap-2">
            <label htmlFor="widget-name">Widget name</label>
            <Input
              id="widget-name"
              type="text"
              value={name}
              autoFocus
              placeholder="e.g. Product updates"
              onChange={(e) => setName(e.target.value)}
            />
          </div>
        ) : null}

        {step === 3 ? (
          <StatusMessage tone="info">
            Your widget starts with a clean default theme. After it’s created, open the Design tab
            to customize the theme, colors, and custom CSS.
          </StatusMessage>
        ) : null}

        {step === 4 && created ? (
          <>
            <StatusMessage tone="success">
              “{created.name}” was created. Publish an announcement, then install the embed on your
              site.
            </StatusMessage>
            <EmbedVerificationStatus firstServedAt={created.firstServedAt} />
            <EmbedCode widgetId={created.id} onCopied={() => markCopied(created.id)} />
            <EmbedInstallGuide />
            <div className="flex flex-col gap-2 border-t border-border pt-3">
              <h3 className="font-semibold">Next steps</h3>
              <div className="flex flex-wrap gap-2">
                <Link to="/content?create=1">
                  <Button variant="secondary">Publish your first announcement</Button>
                </Link>
                <Link to="/overview">
                  <Button variant="secondary">Open setup checklist</Button>
                </Link>
              </div>
            </div>
          </>
        ) : null}
      </div>

      <footer className="flex justify-between gap-3">
        {step === 1 ? (
          <>
            <Button variant="secondary" onClick={close}>
              Cancel
            </Button>
            <Button disabled={!canCreate} onClick={() => setStep(2)}>
              Next
            </Button>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Button variant="secondary" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button disabled={!canCreate || trimmedName.length === 0} onClick={() => setStep(3)}>
              Next
            </Button>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Button variant="secondary" onClick={() => setStep(2)} disabled={submitting}>
              Back
            </Button>
            <Button disabled={!canCreate || submitting} onClick={handleCreate}>
              {submitting ? 'Creating…' : 'Create widget'}
            </Button>
          </>
        ) : null}

        {step === 4 ? <Button onClick={close}>Done</Button> : null}
      </footer>
    </Dialog>
  );
}
