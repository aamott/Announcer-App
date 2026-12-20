/**
 * Install settings section (plan:widget-settings-page): the factual embed
 * verification state, embed-code copying, the developer-handoff mailto path,
 * and the entry back into guided setup (the tailored install guidance home).
 *
 * Verification copy stays honest through the shared
 * {@link EmbedVerificationStatus}: a first-served timestamp proves the
 * runtime served the widget to a browser-originated embed request — never
 * installation on a particular page or client-side rendering. The mailto
 * handoff is deliberately NOT server email; no such backend exists.
 */
import { Link } from 'react-router-dom';
import type { Widget } from '@announceit/types';
import { CopyButton, cn, cardVariants, buttonVariants } from '@announceit/ui';
import { buildEmbedSnippet } from '../../../widgets/embed.js';
import { useCopyEmbed } from '../../../widgets/useCopyEmbed.js';
import { buildDeveloperHandoffMailto } from '../../../widgets/developerHandoff.js';
import { EmbedVerificationStatus } from '../../../widgets/EmbedVerificationStatus.js';

const textLinkClasses = cn(
  `
    inline-flex items-center text-caption font-semibold text-primary underline decoration-primary/40
    underline-offset-2
    hover:decoration-primary
    sm:py-2
  `,
);

export function InstallSection({
  widget,
  canEdit,
}: {
  readonly widget: Widget;
  readonly canEdit: boolean;
}) {
  const snippet = buildEmbedSnippet(widget.id);
  const { copyAction } = useCopyEmbed(widget.id);
  const mailto = buildDeveloperHandoffMailto({ widgetId: widget.id, widgetName: widget.name });

  return (
    <section className={cn(cardVariants(), 'shadow-card md:p-5')} aria-label="Install">
      <h2 className="m-0 text-title font-semibold text-foreground">Install</h2>

      <div className="mt-3">
        <EmbedVerificationStatus firstServedAt={widget.firstServedAt} />
      </div>

      <p className="m-0 mt-4 text-caption font-semibold text-foreground">Embed code</p>
      <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
        <code
          className="
            min-w-0 flex-1 rounded-control border border-border bg-canvas px-3 py-2 font-mono
            text-micro wrap-break-word whitespace-pre-wrap text-foreground
          "
        >
          {snippet}
        </code>
        <CopyButton text={snippet} copyAction={copyAction} copiedLabel="Copied!">
          Copy
        </CopyButton>
      </div>
      <p className="m-0 mt-1 text-micro text-muted">
        Paste this where the widget should appear on your site.
      </p>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <a className={cn(buttonVariants({ variant: 'secondary' }), 'text-caption')} href={mailto}>
          Email instructions to a developer
        </a>
        {/* Hidden for roles that guided setup would bounce back to this page. */}
        {canEdit ? (
          <Link
            className={textLinkClasses}
            to={
              widget.firstServedAt
                ? `/widgets/${widget.id}/setup?restart=1`
                : `/widgets/${widget.id}/setup`
            }
          >
            Restart guided setup
          </Link>
        ) : null}
      </div>
    </section>
  );
}
