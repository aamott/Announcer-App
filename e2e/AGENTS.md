# E2E Test Suite (`e2e`)

## Scope / Purpose

Playwright browser integration specs testing critical end-to-end user journeys across user signup, widget creation, content publishing, collaborator access, and ownership transfer.

## Commands

- **Run all E2E specs**: `npm run test:e2e` (or `npx playwright test`)
- **Run E2E specs in UI mode**: `npm run test:e2e:ui`

## File Map

- `fixtures/` - Test fixtures (`auth.fixture.ts` for pre-authenticated owner context and cached `.auth/owner.json`).
- `helpers/` - Common E2E helpers (`utils.ts` for element lookup, unique entities, dialog interaction).
- `*.spec.ts` - Critical path test specs (`signup`, `widget-creation`, `announcement-publishing`, `collaborator-invitation`, `ownership-transfer`, `widget-rendering`).

Keep this AGENTS.md updated when adding or refactoring files in this directory.
