/**
 * Concise, platform-neutral installation guidance for the first-run Overview
 * checklist. The per-platform copy comes from the guided-setup source of truth
 * so the checklist stays compatible without owning a second set of instructions.
 */
import { SETUP_PLATFORMS } from './guidedSetupPlatforms.js';

export function EmbedInstallGuide() {
  return (
    <section className="flex flex-col gap-2" aria-label="Install the embed snippet">
      <h3 className="font-semibold">Install the embed snippet</h3>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-caption text-muted">
        {SETUP_PLATFORMS.map((platform) => (
          <li key={platform.id}>
            <strong className="text-foreground">{platform.name}:</strong> {platform.guideSummary}
          </li>
        ))}
      </ul>
      <p className="text-caption text-muted">
        Save or publish the page, then visit it. AnnounceIt verifies the browser-embed serve path
        automatically the first time the runtime serves the active widget to that browser request.
      </p>
    </section>
  );
}
