# Story: Widget settings page

- **Epic:** `plan:ui-overhaul`
- **Difficulty:** medium
- **Priority:** P1
- **Depends on:** `plan:widget-page`; the allowed-websites control also depends on `plan:domain-allowlist`

## Goal

Create `/widgets/:id/settings` as the single home for widget configuration, install facts, and owner-only lifecycle actions. People management is deliberately absent.

## Scope

- Replace the `SettingsTab.tsx` + WidgetSettings.tsx tab presentation (both now removed) with a routed settings page composed of General, Install, and Lifecycle & danger sections.
- General: widget name, `maxItems` ("items shown at once"), restricted-state message, and allowed websites. `maxItems` and the restricted message move out of the designer permanently; Settings is their only home.
- Treat the allowed-websites control as the Settings-only home for the config introduced by `plan:domain-allowlist`; if that backend/type work has not landed, do not fake enforcement or render a dead control.
- Install: factual `EmbedVerificationStatus`, embed-code copy, tailored install guidance entry, "restart guided setup" link to `/widgets/:id/setup`, and the email-to-developer path established by `plan:widget-guided-setup`.
- Lifecycle & danger: unpublish/publish, archive/restore, transfer ownership, and delete with explicit consequence copy. Move transfer ownership out of `apps/dashboard/src/sharing/Sharing.tsx`; keep it a dedicated confirmed flow (target already active, former owner becomes "Can edit widget", billing does not move), not a role dropdown.
- Preserve owner/editor degradation: non-owner editors may see General + Install only; Lifecycle & danger is hidden, and viewers do not receive a settings affordance.

## Acceptance

- Every former settings capability has exactly one home; no People/invite control appears on this page.
- Saving name/config uses the existing typed widget update paths, fails loudly, and preserves dirty/error feedback on small screens.
- Delete copy continues to state that embeds stop rendering, history is preserved, and restoration requires support.
- Old `/widgets/:id/settings` URLs land on this page through the redirect contract rather than the removed tab implementation.
- Update `WidgetSettings.test.tsx` or replacement page tests and any affected e2e selectors; `npm run verify` passes.
- Update `plans/features/ui-design-widgets.md`; if allowed-domain copy ships here, keep `plans/features/security.md` aligned with `plan:domain-allowlist`.

## Mockups

`widget-settings.html`

## Implementation notes (active)

- **Allowed websites: NOT shipped.** No domain/allowlist field exists in the schema, migrations, or `packages/types` (`plan:domain-allowlist` has not landed), so per this spec no control is rendered and nothing is faked. `plans/features/security.md` already states the allowlist does not exist yet, so it stays accurate unchanged.
- **maxItems control adaptation:** the mockup's fixed-choice select cannot represent arbitrary persisted integers; the shipped select offers curated values plus any non-standard persisted value as its own option (never silently rewrites data).
- **Designer field removal is NOT part of this story's diff:** `plan:designer-route` (which depends on this story) explicitly owns removing name/maxItems/restricted-message editing from the designer. This story establishes their Settings home; until the designer story lands the fields temporarily live in both places, which the dependency ordering anticipates.
- **Developer handoff:** implemented as the `mailto:` path in `apps/dashboard/src/widgets/developerHandoff.ts` (pure, shared) because no server email endpoint exists; the guided-setup story can reuse the same builder.
- Delete + transfer use the shared `ConfirmDialog` rather than inline two-step buttons — the "…" trigger labels follow the platform dialog convention.
