/** Concise, platform-neutral installation guidance for common website builders. */
export function EmbedInstallGuide() {
  return (
    <section className="flex flex-col gap-2" aria-label="Install the embed snippet">
      <h3 className="font-semibold">Install the embed snippet</h3>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-caption text-muted">
        <li>
          <strong className="text-foreground">Plain HTML:</strong> paste the full snippet into the
          page HTML where the widget should appear.
        </li>
        <li>
          <strong className="text-foreground">WordPress:</strong> add a Custom HTML block, or use an
          HTML/embed/code area provided by your theme or builder, and paste the snippet there.
        </li>
        <li>
          <strong className="text-foreground">Webflow:</strong> paste the snippet into an Embed
          element or another custom code area available for the page or site.
        </li>
        <li>
          <strong className="text-foreground">Squarespace:</strong> add a Code Block or use a custom
          code area available for the page or site, then paste the snippet.
        </li>
      </ul>
      <p className="text-caption text-muted">
        Save or publish the page, then visit it. AnnounceIt verifies the browser-embed serve path
        automatically the first time the runtime serves the active widget to that browser request.
      </p>
    </section>
  );
}
