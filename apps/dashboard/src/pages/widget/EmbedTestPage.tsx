/**
 * Development-only embed test page. It gives local development a real browser
 * host page without pretending that serve-path verification proves production
 * installation. The route is excluded from production builds in routes.tsx.
 */
import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { buildEmbedSnippet, widgetRuntimeOrigin } from '../../widgets/embed.js';

export function EmbedTestPage() {
  const { widgetId = '' } = useParams();
  const runtimeOrigin = widgetRuntimeOrigin();

  useEffect(() => {
    if (!widgetId) return;
    const script = document.createElement('script');
    script.src = `${runtimeOrigin}/embed/${encodeURIComponent(widgetId)}.js`;
    script.async = true;
    document.body.appendChild(script);
    return () => {
      script.remove();
    };
  }, [runtimeOrigin, widgetId]);

  return (
    <main className="mx-auto min-h-screen w-full max-w-copy bg-canvas px-4 py-8 text-foreground">
      <Link
        to={`/widgets/${widgetId}/setup`}
        className="text-caption font-semibold text-primary hover:underline"
      >
        Back to guided setup
      </Link>
      <h1 className="m-0 mt-5 text-heading font-semibold">Local embed test</h1>
      <p className="m-0 mt-3 text-body text-muted">
        This development-only page loads the real embed loader from{' '}
        <span className="font-mono text-caption">{runtimeOrigin}</span>. When the runtime serves the
        widget, guided setup should verify on the next uncached payload request. First loads are
        usually immediate; repeat loads can wait for the short embed cache.
      </p>
      <p className="m-0 mt-2 text-caption text-muted">
        This checks the browser embed serve path. Before release, still test the snippet on the real
        published site.
      </p>

      <section className="mt-8 rounded-card border border-border bg-surface p-4 shadow-card">
        <h2 className="m-0 text-title font-semibold">Embedded widget</h2>
        <div className="mt-4 rounded-control border border-border bg-canvas p-4">
          {/* Force a fresh mount node when the dev route's widget id changes.
              The injected loader cannot be cancelled after it starts fetching;
              replacing the element keeps a late response for the previous id
              writing only to the detached old node. */}
          <div key={widgetId} data-announceit={widgetId} />
        </div>
      </section>

      <details className="mt-6 rounded-card border border-border bg-surface p-4 shadow-card">
        <summary className="cursor-pointer text-body font-semibold">Embed code used here</summary>
        <pre
          className="
            m-0 mt-3 overflow-x-auto rounded-control border border-border bg-canvas p-3 font-mono
            text-micro/relaxed
          "
        >
          <code>{buildEmbedSnippet(widgetId, runtimeOrigin)}</code>
        </pre>
      </details>
    </main>
  );
}
