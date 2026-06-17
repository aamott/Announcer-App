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
import type { Widget, WidgetType } from '@announceit/types';
import { Button, StatusMessage } from '@announceit/ui';
import { EmbedCode } from './EmbedCode.js';
import styles from './CreateWidgetWizard.module.css';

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
    <div className={styles.overlay} role="presentation" onClick={close}>
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <header className={styles.header}>
          <p className={styles.stepLabel}>Step {step} of 4</p>
          <h2 id={titleId} className={styles.title}>
            {STEP_TITLES[step]}
          </h2>
        </header>

        {!canCreate && step !== 4 ? (
          <StatusMessage tone="warning">
            {capMessage ?? 'You have reached your plan’s widget limit.'}
          </StatusMessage>
        ) : null}
        {error ? <StatusMessage tone="error">{error}</StatusMessage> : null}

        <div className={styles.body}>
          {step === 1 ? (
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>Widget type</legend>
              {WIDGET_TYPE_OPTIONS.map((option) => (
                <label key={option.type} className={styles.typeOption}>
                  <input
                    type="radio"
                    name="widget-type"
                    value={option.type}
                    checked={type === option.type}
                    onChange={() => setType(option.type)}
                  />
                  <span>
                    <strong>{option.label}</strong>
                    <span className={styles.typeDesc}>{option.description}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : null}

          {step === 2 ? (
            <div className={styles.field}>
              <label htmlFor="widget-name">Widget name</label>
              <input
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
              Your widget starts with a clean default theme. After it’s created, open the Design
              tab to customize the theme, colors, and custom CSS.
            </StatusMessage>
          ) : null}

          {step === 4 && created ? (
            <>
              <StatusMessage tone="success">
                “{created.name}” is ready. Copy the embed code below to add it to your site.
              </StatusMessage>
              <EmbedCode widgetId={created.id} />
            </>
          ) : null}
        </div>

        <footer className={styles.footer}>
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

          {step === 4 ? (
            <Button onClick={close}>Done</Button>
          ) : null}
        </footer>
      </div>
    </div>
  );
}
