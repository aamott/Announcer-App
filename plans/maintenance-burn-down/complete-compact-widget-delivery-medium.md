# Story: Compact embed responses and simplify the renderer

- Epic `plan:maintenance-burn-down`
- Specs `plans/features/embed-ux.md` and `plans/features/infrastructure.md`

## Scope

- Make the generated embed request a versioned rendered-only payload. The unversioned endpoint retains the raw fields for older loaders and integrations. Both formats use the same content snapshot and live lifecycle, domain, billing, and fraud checks. Tag the existing sampled activity logs so legacy demand can be evaluated without adding logs or network calls.
- Separate the theme catalog and widget markup from the renderer's markup and CSS builder behind the existing exports. Preserve byte-for-byte rendered output and the offline snapshot contract.
- Extract Designer save and local preview import/export from the view while preserving the shared draft and reviewed-import compare-and-swap. Keep failures retryable and test edits that arrive during a save.

## Acceptance

- The normal embed makes one compact payload request. The unversioned response and both withdrawal contracts still work.
- The versions use the same internal cache key. The new response keeps the existing browser TTL and billing path.
- Live embeds, dashboard preview, and downloaded preview use the same renderer. Repository verification and affected browser tests pass.

## Verification

The 15-announcement fixture fell from 11,261 to 8,582 bytes uncompressed and 1,717 to 1,386 bytes under gzip. The Callout fixture fell from 1,349 to 1,197 bytes under gzip. The renderer checksum matched across eight layouts and seven themes, covering normal and scoped CSS, empty content, and offline snapshots.

All 12 affected Chromium tests passed. Runtime tests covered versioning, shared cache reuse, domain and billing guard behavior, and sampled logs. Designer regressions covered repeated Save, exact CSS retained during a save, authoritative token merges, and stale import rejection. Both Worker integration checks and full repository verification passed. The dashboard build passed with the existing chunk-size warning.
