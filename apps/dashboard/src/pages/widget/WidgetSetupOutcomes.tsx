/**
 * Terminal-outcome sections for guided widget setup focus mode: the shame-free
 * stale-escalation troubleshooting view and the one-time success moment. The
 * interactive setup sections live in `WidgetSetupSections.tsx`; everything
 * here is reached only through verification phase derivation.
 */
import { Link } from 'react-router-dom';
import { WIDGET_TYPES, type WidgetType } from '@announceit/types';
import { buttonVariants, cn } from '@announceit/ui';
import { buildEmbedSnippet } from '../../widgets/embed.js';
import {
  EmbedVerificationStatus,
  formatFirstServedAt,
} from '../../widgets/EmbedVerificationStatus.js';
import type { SetupPlatform } from '../../widgets/guidedSetupPlatforms.js';

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary';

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
          className={cn(buttonVariants({ fullWidth: true }), 'px-5 py-3 hover:opacity-90')}
        >
          {widgetType === 'announcement'
            ? 'Post your first announcement'
            : `Add ${WIDGET_TYPES[widgetType].label} content`}
        </Link>
      </div>
    </section>
  );
}
