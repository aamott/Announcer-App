/**
 * Presentational sections for guided widget setup focus mode.
 *
 * Data fetching, routing, and verification polling stay in WidgetSetupPage;
 * these components own the phone-first focus-mode markup from the approved
 * setup/stale/done mockups. All color and surface choices use semantic tokens.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { WIDGET_TYPES, type WidgetType } from '@announceit/types';
import { Link } from 'react-router-dom';
import { CopyButton, Input, Textarea, cn } from '@announceit/ui';
import { buildEmbedSnippet } from '../../widgets/embed.js';
import {
  SETUP_PLATFORMS,
  type SetupPlatform,
  type SetupPlatformId,
} from '../../widgets/guidedSetupPlatforms.js';
import { buildDeveloperHandoffMailto } from '../../widgets/developerHandoff.js';
import { useCopyEmbed } from '../../widgets/useCopyEmbed.js';
import {
  EmbedVerificationStatus,
  formatFirstServedAt,
} from '../../widgets/EmbedVerificationStatus.js';

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary';

const skipLinkClasses = cn(
  'sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-control',
  'focus:bg-primary focus:px-3 focus:py-2 focus:font-semibold focus:text-primary-contrast',
);

export function SetupFocusShell({
  widgetName,
  step,
  children,
}: {
  readonly widgetName: string;
  readonly step: 1 | 2 | 3 | null;
  readonly children: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-canvas text-foreground">
      <a href="#main" className={skipLinkClasses}>
        Skip to main content
      </a>
      <header className="sticky top-0 z-30 border-b border-border bg-canvas/95 backdrop-blur-sm">
        <div
          className="
            mx-auto grid h-14 max-w-setup-header grid-cols-setup-header items-center gap-2 px-4
          "
        >
          <Link
            to="/widgets"
            className={cn(
              'inline-flex w-fit shrink-0 items-center gap-1.5 rounded-control p-1.5',
              'text-caption font-semibold whitespace-nowrap text-muted transition-feedback',
              'hover:text-foreground sm:px-2',
              focusRing,
            )}
          >
            <span aria-hidden="true">✕</span>
            <span>Exit setup</span>
          </Link>
          <p className="m-0 min-w-0 truncate text-center text-caption font-semibold text-foreground">
            {widgetName}
          </p>
          <p className="m-0 justify-self-end text-micro font-semibold whitespace-nowrap text-muted">
            {step === null ? 'Setup' : `Step ${step} of 3`}
          </p>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-setup px-4 pt-6 pb-20 md:pt-10">
        {children}
      </main>
    </div>
  );
}

export function LocalEmbedTestLink({ widgetId }: { readonly widgetId: string }) {
  if (!import.meta.env.DEV) return null;
  return (
    <section
      className="mt-4 rounded-card border border-border bg-surface p-4 shadow-card"
      aria-labelledby="local-embed-test-title"
    >
      <h2 id="local-embed-test-title" className="m-0 text-body font-semibold text-foreground">
        Local development shortcut
      </h2>
      <p className="m-0 mt-1 text-caption text-muted">
        Open a dashboard-hosted test page that loads the real embed loader. This verifies the serve
        path without publishing a website; still test the real site before release.
      </p>
      <Link
        to={`/dev/embed-test/${widgetId}`}
        target="_blank"
        rel="noreferrer"
        className={cn(
          'mt-3 inline-flex items-center justify-center rounded-control bg-primary px-4 py-2.5',
          'text-body font-semibold text-primary-contrast transition-feedback hover:opacity-90',
          focusRing,
        )}
      >
        Open local embed test page
      </Link>
    </section>
  );
}

export function PlatformPicker({
  selectedId,
  onSelect,
}: {
  readonly selectedId: SetupPlatformId | null;
  readonly onSelect: (platformId: SetupPlatformId) => void;
}) {
  return (
    <section aria-labelledby="platform-title">
      <p className="m-0 text-micro font-semibold tracking-wide text-primary uppercase">Install</p>
      <h1
        id="platform-title"
        tabIndex={-1}
        className="m-0 mt-2 text-heading font-semibold text-foreground"
      >
        Where is your website built?
      </h1>
      <p className="m-0 mt-2 text-body text-muted">
        Choose once. We’ll only show the steps for that tool.
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2" role="group" aria-label="Website platforms">
        {SETUP_PLATFORMS.map((platform) => {
          const selected = platform.id === selectedId;
          return (
            <button
              key={platform.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(platform.id)}
              className={cn(
                'flex min-h-20 cursor-pointer items-center justify-between gap-3 rounded-card',
                'bg-surface p-4 text-left shadow-card transition-feedback',
                focusRing,
                selected
                  ? 'border-2 border-primary-solid bg-primary-subtle'
                  : 'border border-border hover:border-primary',
              )}
            >
              <span>
                <span className="block text-body font-semibold text-foreground">
                  {platform.name}
                </span>
                <span className="mt-1 block text-micro text-muted">{platform.tagline}</span>
              </span>
              {selected ? (
                <span
                  aria-hidden="true"
                  className="
                    flex size-5 shrink-0 items-center justify-center rounded-full bg-primary
                    text-micro font-bold text-primary-contrast
                  "
                >
                  ✓
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className="size-5 shrink-0 rounded-full border border-border"
                />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function EmbedPasteBlock({ widgetId }: { readonly widgetId: string }) {
  const snippet = buildEmbedSnippet(widgetId);
  const { copyAction } = useCopyEmbed(widgetId);

  return (
    <div className="mt-2 overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <pre
        className="
          m-0 overflow-x-auto border-b border-border bg-canvas p-3 font-mono text-micro/relaxed
          text-foreground
        "
      >
        <code>{snippet}</code>
      </pre>
      <CopyButton
        text={snippet}
        copyAction={copyAction}
        variant="primary"
        copiedLabel="Copied!"
        className="w-full rounded-none border-0 py-3"
      >
        Copy embed code
      </CopyButton>
    </div>
  );
}

function SquarespaceCodeBlockIllustration() {
  return (
    <div
      className="mt-3 max-w-56 rounded-card border border-border bg-surface p-2 shadow-card"
      aria-hidden="true"
    >
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-control border border-border bg-canvas p-2 text-center">
          <span className="mx-auto block h-1.5 w-8 rounded-full bg-border" />
          <span className="mt-2 block text-micro text-muted">Text</span>
        </div>
        <div
          className="
            rounded-control border-2 border-primary-solid bg-primary-subtle p-2 text-center
          "
        >
          <span
            className="
              mx-auto flex size-6 items-center justify-center rounded-control bg-primary font-mono
              text-micro font-semibold text-primary-contrast
            "
          >
            &lt;/&gt;
          </span>
          <span className="mt-1.5 block text-micro font-semibold text-foreground">Code</span>
        </div>
      </div>
    </div>
  );
}

export function PlatformInstallSteps({
  platform,
  widgetId,
}: {
  readonly platform: SetupPlatform;
  readonly widgetId: string;
}) {
  return (
    <section className="mt-10" aria-labelledby="platform-steps-title">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="m-0 text-micro font-semibold tracking-wide text-primary uppercase">
            {platform.name} steps
          </p>
          <h2
            id="platform-steps-title"
            className="m-0 mt-1 text-title font-semibold text-foreground"
          >
            Put it on the page
          </h2>
        </div>
        <a
          href="#platform-title"
          className="shrink-0 text-caption font-semibold text-primary underline"
        >
          Change platform
        </a>
      </div>

      <ol className="m-0 mt-4 list-none space-y-4 p-0">
        {platform.steps.map((step, index) => (
          <li key={step.title} className="flex gap-3">
            <span
              className="
                flex size-7 shrink-0 items-center justify-center rounded-full bg-primary
                text-caption font-semibold text-primary-contrast
              "
            >
              {index + 1}
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="m-0 text-body font-semibold text-foreground">{step.title}</p>
              <p className="m-0 mt-1 text-caption text-muted">{step.body}</p>
              {platform.id === 'squarespace' && index === 1 ? (
                <SquarespaceCodeBlockIllustration />
              ) : null}
              {step.pasteEmbed ? <EmbedPasteBlock widgetId={widgetId} /> : null}
              {step.caution ? (
                <p className="m-0 mt-2 text-micro text-muted">{step.caution}</p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function DeveloperHandoff({
  widgetId,
  widgetName,
  platform,
}: {
  readonly widgetId: string;
  readonly widgetName: string;
  readonly platform: SetupPlatform;
}) {
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const setupUrl = `${window.location.origin}/widgets/${widgetId}/setup`;
  const mailto = useMemo(
    () =>
      buildDeveloperHandoffMailto({
        widgetId,
        recipientEmail: email,
        note,
        widgetName,
        platform,
        setupUrl,
      }),
    [email, note, platform, setupUrl, widgetId, widgetName],
  );

  return (
    <details
      id="developer-handoff"
      className="mt-4 rounded-card border border-border bg-surface p-4 shadow-card"
    >
      <summary
        className={cn(
          'cursor-pointer list-none text-body font-semibold text-foreground',
          focusRing,
        )}
      >
        <span aria-hidden="true" className="mr-1 text-muted">
          ▸
        </span>
        I have a developer — email the instructions
      </summary>
      <div className="mt-4 grid gap-3">
        <p className="m-0 text-caption text-muted">
          This opens a prefilled draft in your email app with the embed snippet, placement steps,
          and setup link. AnnounceIt does not send this email on a server.
        </p>
        <label className="grid gap-1.5 text-caption font-semibold text-foreground">
          Developer email
          <Input
            type="email"
            value={email}
            placeholder="developer@example.com"
            autoComplete="email"
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label className="grid gap-1.5 text-caption font-semibold text-foreground">
          Optional note
          <Textarea
            rows={3}
            value={note}
            placeholder="Please add this near the top of the page."
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        <a
          href={mailto}
          className={cn(
            'inline-flex w-full items-center justify-center rounded-control border border-border',
            'bg-canvas px-4 py-2.5',
            'text-body font-semibold text-foreground transition-feedback hover:bg-surface sm:w-fit',
            focusRing,
          )}
        >
          Open email draft
        </a>
      </div>
    </details>
  );
}

const TROUBLESHOOTING_CAUSES = [
  {
    title: 'Has the page been published?',
    body: 'Saving a draft or previewing inside the builder does not count. Publish or update the page, then open its real public URL once.',
  },
  {
    title: 'Was it pasted into an embed-capable place?',
    body: 'If you can see the embed code as text on the page, it was pasted into a text-only field. Move it into the custom HTML, code, or embed feature for your platform.',
  },
  {
    title: 'Is caching or preview mode hiding it?',
    body: 'Open the public page in a normal browser tab, not the builder preview. If your site uses caching or script optimization, clear the page cache or exclude this script.',
  },
  {
    title: 'Does the browser use an approved public address?',
    body: 'A staging or temporary builder domain can differ from the real site. If allowed websites are configured, the exact hostname — including any www variant — must be approved; domain settings are available after setup.',
  },
] as const;

export function StaleTroubleshooting({
  platform,
  widgetId,
}: {
  readonly platform: SetupPlatform;
  readonly widgetId: string;
}) {
  const snippet = buildEmbedSnippet(widgetId);
  return (
    <>
      <section className="mt-8" aria-labelledby="troubleshoot-title">
        <h2 id="troubleshoot-title" className="m-0 text-title font-semibold text-foreground">
          The four most likely causes
        </h2>
        <ol className="m-0 mt-4 list-none space-y-3 p-0">
          {TROUBLESHOOTING_CAUSES.map((cause, index) => (
            <li
              key={cause.title}
              className="flex gap-3 rounded-card border border-border bg-surface p-4 shadow-card"
            >
              <span
                className="
                  flex size-7 shrink-0 items-center justify-center rounded-full bg-warning
                  text-caption font-semibold text-warning-contrast
                "
              >
                {index + 1}
              </span>
              <div className="min-w-0">
                <p className="m-0 text-body font-semibold text-foreground">{cause.title}</p>
                <p className="m-0 mt-1 text-caption text-muted">{cause.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <details className="mt-6 rounded-card border border-border bg-surface p-4 shadow-card">
        <summary
          className={cn(
            'cursor-pointer list-none text-body font-semibold text-foreground',
            focusRing,
          )}
        >
          <span aria-hidden="true" className="mr-1 text-muted">
            ▸
          </span>
          Review the {platform.name} steps and embed code
        </summary>
        <div className="mt-4 rounded-card border border-border bg-canvas p-3">
          <p className="m-0 text-caption font-semibold text-foreground">Quick version</p>
          <ol className="m-0 mt-2 list-decimal space-y-1.5 pl-5 text-caption text-muted">
            {platform.steps.map((step) => (
              <li key={step.title}>{step.title}</li>
            ))}
          </ol>
        </div>
        <pre
          className="
            m-0 mt-3 overflow-x-auto rounded-card border border-border bg-canvas p-3 font-mono
            text-micro/relaxed text-foreground
          "
        >
          <code>{snippet}</code>
        </pre>
      </details>
    </>
  );
}

export function SetupSuccess({
  widgetId,
  widgetName,
  firstServedAt,
  widgetType,
}: {
  readonly widgetId: string;
  readonly widgetName: string;
  readonly firstServedAt: string;
  readonly widgetType: WidgetType;
}) {
  return (
    <section className="pt-4 text-center md:pt-8" aria-labelledby="setup-success-title">
      <span
        className="
          mx-auto flex size-16 items-center justify-center rounded-full bg-success
          text-success-contrast shadow-card
        "
      >
        <svg
          className="size-8"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 12.5l5 5L20 6.5" />
        </svg>
      </span>
      <p className="m-0 mt-5 text-micro font-semibold tracking-wide text-success uppercase">
        Setup complete
      </p>
      <h1 id="setup-success-title" className="m-0 mt-2 text-heading font-semibold text-foreground">
        It’s live!
      </h1>
      <p className="m-0 mt-3 text-body text-muted">
        We saw the runtime serve <span className="font-semibold text-foreground">{widgetName}</span>{' '}
        to a browser-originated embed request at{' '}
        <time dateTime={firstServedAt}>{formatFirstServedAt(firstServedAt)}</time>.
      </p>
      <p className="m-0 mt-2 text-caption text-muted">
        That verifies the serve path; it does not prove installation in a particular location or
        successful client-side rendering.
      </p>

      <div className="mx-auto mt-6 max-w-copy">
        <EmbedVerificationStatus variant="setup" firstServedAt={firstServedAt} />
      </div>

      <div className="mx-auto mt-7 grid max-w-copy gap-2">
        <Link
          to={
            widgetType === 'announcement'
              ? `/content?create=1&widget=${widgetId}`
              : `/widgets/${widgetId}`
          }
          className={cn(
            'inline-flex w-full items-center justify-center gap-2 rounded-card border',
            'border-transparent bg-primary px-5 py-3',
            'text-body font-semibold text-primary-contrast transition-feedback hover:opacity-90',
            focusRing,
          )}
        >
          {widgetType === 'announcement'
            ? 'Post your first announcement'
            : `Add ${WIDGET_TYPES[widgetType].label} content`}
        </Link>
      </div>
    </section>
  );
}
