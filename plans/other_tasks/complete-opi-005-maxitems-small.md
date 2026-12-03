# OPI-005 — Configurable `maxItems` per widget

- **Phase / WP:** Phase 1 Hardening gate (pre-Phase 2)
- **Difficulty:** small
- **Urgency:** high (gates Phase 2)
- **Plan ref:** `plans/pending-phase1-hardening-medium.md`
- **Status:** complete

## Goal

Cap the number of announcements rendered in a widget feed. Configurable per
widget via the dashboard designer; enforced by the widget runtime. Backward
compatible — existing widgets without the field render unbounded.

## Scope

Spans three packages + one migration:

1. `packages/types` — add `maxItems: number | null` to `WidgetConfig`
2. `supabase/migrations/0006_widget_config_max_items.sql` — update column
   default + backfill existing rows
3. `apps/widget-runtime` — enforce cap in fetch + defensive slice + pure helper
4. `apps/dashboard` designer — Basics tab numeric input + state + dirty-tracking

## Out of scope

- Blog widget, scheduled publishing, drafts (Phase 2+)
- Index on `(widget_id, sort_order)` (noted as future perf, not required here)
- Zod runtime validation (no existing zod; out of scope — types + DB default suffice)
- E2E Playwright coverage (unit + integration suffice per plan acceptance)

## Design decisions

- **Type:** `readonly maxItems: number | null` on `WidgetConfig`. `null` = unbounded
  (backward compat for existing rows lacking the key).
- **Storage:** JSONB key in existing `config` column — no new column. Migration
  updates the column `default` and backfills existing rows to `null` for shape
  uniformity.
- **Enforcement (runtime):** two layers.
  1. Query limit — pass `maxItems` into `fetchPublishedAnnouncements`, append
     `&limit=N` to the PostgREST URL (applied after `order`, so first N by sort
     order — correct behavior).
  2. Defensive slice — pure helper `capAnnouncements(announcements, maxItems)`
     called in `loadWidgetPayload`. Belt-and-suspenders if fetch path changes.
- **Designer:** add to **Basics tab** (behavioral config lives there alongside
  name/type/embed). `<input type="number">` with `min=1`, helper text. Empty
  string → `null` (unbounded). New `setMaxItems` setter in `useDesignerState`,
  threaded via `onSetMaxItems` prop on `DesignerEditor`.
- **Dirty-tracking:** update `configsEqual` to compare `maxItems`; update
  `normalizeConfig` to carry `maxItems` through and coerce empty/invalid → `null`.
- **Edge cases:** `null` → unbounded; `<= 0` → treat as `null` (clamp in
  `normalizeConfig` + `capAnnouncements`); `NaN`/non-numeric → `null`.

## Tasks

- [x] Add `maxItems: number | null` to `WidgetConfig` in `packages/types/src/models.ts`
- [x] Write `supabase/migrations/0006_widget_config_max_items.sql` (alter default + backfill)
- [x] Add `capAnnouncements` pure helper in `apps/widget-runtime/src/data.ts`
- [x] Pass `maxItems` into `fetchPublishedAnnouncements` (append `&limit=N` when non-null)
- [x] Call `capAnnouncements` in `loadWidgetPayload` (defensive slice)
- [x] Add `setMaxItems` to `useDesignerState` (mirror `setThemeId` pattern)
- [x] Add `onSetMaxItems` prop + Basics tab numeric input to `DesignerEditor.tsx`
- [x] Update `normalizeConfig` + `configsEqual` in `apps/dashboard/src/widgets/designer/config.ts`
- [x] Update `defaultWidgetConfig` in `packages/api-client/src/widgets.ts`
- [x] Tests: `config.test.ts` (maxItems dirty + normalize), `preview.test.ts`
  (`makeConfig` default), `WidgetDesignerDialog.test.tsx` (edit maxItems dirties
  + persists), runtime `capAnnouncements` unit test, `data.integration.test.ts`
  (overflow case — deferred; pure unit test covers the logic)
- [x] `npm run typecheck && npm run lint && npm run test:run` green

## Acceptance

- Cap configurable per widget via designer Basics tab
- Runtime honors cap (query limit + defensive slice)
- `null`/missing/invalid `maxItems` → unbounded (backward compat)
- Designer exposes numeric input; editing it dirties the Save button
- Unit + runtime tests cover: cap applied, overflow sliced, null unbounded,
  invalid coerced to null
- `typecheck && lint && test:run` green
- Migration `0006` is idempotent and backfills existing rows

## Verification

```bash
npm run typecheck && npm run lint && npm run test:run
npm run db:migrate   # if Supabase available locally
npm run verify:worker # if Supabase + TEST_WIDGET_ID available
```

## Risks

- **Dirty-tracking regression** — `configsEqual` must compare `maxItems` or Save
  won't enable for maxItems-only edits. Covered by test.
- **PostgREST limit semantics** — `limit` applies after `order`, returning first N
  by sort order. Verified correct; no separate sort needed.
- **Existing rows** — backfill to `null` keeps them unbounded (no behavior change).
