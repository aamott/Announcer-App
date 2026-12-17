# Refactor backlog

Living list of known refactor candidates. Not a work queue in priority order — a shared memory so decay is never invisible. Anyone who touches code and notices bloat, duplication, or a structural smell adds an entry instead of fixing it mid-story (unrelated drive-by rewrites obscure story diffs).

## Cadence

**Run a refactor pass between stories, not during them.** A natural rhythm: one small backlog item after each completed story, or a focused cleanup story after every 2–3 feature stories. Refactor passes get their own branches and PRs, their own verify-green run, and never mix behavior changes into the same diff.

Entries are removed when done or when the area is rewritten. Keep entries small enough to fit one PR; split anything bigger.

## Entries

| Added | Area | Size | Notes |
| --- | --- | --- | --- |
| 2026-12-08 | `apps/dashboard/src/widgets/designer/DesignerEditor.tsx` (651 lines) | medium | Past the 500-line refactor-candidate threshold and approaching the 800 limit. Controls, theme gallery, and disclosures likely separate cleanly. |
| 2026-12-08 | `apps/dashboard/src/pages/widget/WidgetSetupSections.tsx` (529) + `apps/dashboard/src/content/AnnouncementEditor.tsx` (521) | small-med | Both past the threshold; watch for duplication between per-platform instruction rendering. |
| 2026-12-08 | ConfirmButton inside DropdownMenu is mouse-only | small | Pre-existing keyboard gap noted during the ui-primitives story: inline two-step delete doesn't participate in menu keyboard navigation. Needs menu-aware focus handling or a different composition. |
| 2026-12-08 | Duplicated table/row-card desktop-mobile split | small | WidgetsPage, ContentPage, and the widget announcement list each implement the "table ≥768px, cards on phones" responsive pattern. A second real consumer pattern exists — evaluate a shared responsive list primitive now that ≥2 consumers are stable. |
| 2026-12-08 | `apps/dashboard/src/widgets/OnboardingChecklist.tsx` (434) | small | Approaching threshold; first-run checklist logic may compress after guided-setup ownership settles. |
| 2026-12-09 | Workers runtime type alignment | small-med | `@cloudflare/workers-types` v5 exposes latest runtime types while both Workers use compatibility date 2024-12-01. Evaluate generated `wrangler types` output or an intentional compatibility-date bump in a dedicated validation pass. |
| 2026-12-09 | React Compiler lint preset adoption | medium | `eslint-plugin-react-hooks` v7 manual rules are clean, but its flat `recommended` preset surfaces 42 unexamined findings (`set-state-in-effect`, refs, purity, globals). Triage in a dedicated UI refactor pass rather than adopting piecemeal. |
| 2026-12-12 | Auth form machinery duplication | small-med | Sign-in, sign-up, reset/update password, and verification pages duplicate ordered validation, field-error clearing, Turnstile wiring, Google SSO handling, and busy/fieldset composition. Extract a shared hook/composition only after documenting intentional per-page divergences such as recovery-session Turnstile behavior. |
| 2026-12-12 | Sonar cognitive-complexity remediation | medium | `sonarjs/cognitive-complexity` is temporarily off so the lint rollout did not force large mechanical extractions. Re-enable in a dedicated refactor pass; hotspots include `ContentPage`, `BillingPage`, `AnnouncementEditor`, `attention.ts`, `sanitize-css.ts`, `apps/api/src/router.ts`, and the longer scripts. |
| 2026-12-13 | Dashboard bundle size | medium | The production build reports a 224 kB gzip entry chunk and a 1.06 MB gzip lazy code editor. Measure which dependencies load in the initial route and which Monaco languages the CSS editor needs before changing the split. |
| 2026-12-17 | Shared widget renderer | medium | Move the theme catalog and token resolution out of `packages/widget-renderer/src/index.ts`. Separate markup by widget family behind the existing renderer API before adding shell placement. |
| 2026-12-17 | Public embed payload | medium | Measure compressed response size and actual legacy-loader usage. Version the payload and retire the duplicate raw config and announcements after consumers migrate. |
| 2026-12-17 | Authored CSS compatibility | large | Define a migration path for embeds whose host CSS or authored rules cross widget boundaries. Evaluate opt-in Shadow DOM with a documented inherited-token contract and cover existing site selectors before stronger isolation. |
| 2026-12-17 | Designer workspace boundary | medium | Extract draft import/export and save lifecycle from `WidgetDesigner.tsx` before adding shell placement. Keep one shared draft and the reviewed-import compare-and-swap behavior. |

- **`apps/api/src/collaborators.ts` (520 lines)** crossed the refactor-candidate threshold during invite-lifecycle wiring. Slice 2+ will add invitation commands/redemption as SEPARATE modules per the decomposition plan, but this file itself warrants extraction of response-building/lookup helpers once the cutover lands.
