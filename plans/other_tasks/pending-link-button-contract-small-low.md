# Add a shared link-button contract

- **Difficulty:** small
- **Urgency:** low
- **Source:** 2026-12-09 review triage

## Problem

Several navigation actions render a real `<button>` inside a React Router `<Link>`, creating invalid nested interactive content and potentially duplicate/ambiguous keyboard stops. Patching instances one at a time would duplicate button classes and increase drift.

## Scope

- Add one design-system contract for navigation actions — for example a `ButtonLink`/link variant or exported button styling primitive — that renders a single anchor.
- Migrate the known nested cases in the create-widget wizard, widget settings, widget detail, and grep-discovered equivalents.
- Preserve external-link and router-link behavior deliberately.

## Acceptance

- No dashboard navigation action nests a native button inside a link.
- Keyboard interaction exposes one focusable/activatable element per action with unchanged visual treatment.
- Tests or lint-covered examples protect the shared contract.
- `npm run verify` passes.
