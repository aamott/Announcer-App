# API Client Package (`packages/api-client`)

## Scope / Purpose

Typed API client SDK and data transformation mappers for frontend applications and worker services.

## Commands

- `npm run test`: Run unit test suite (`vitest run`)

## File Map

- `src/index.ts` - Library entrypoint and exports
- `src/client.ts` - Base HTTP fetch wrapper with authorization header handling
- `src/announcements.ts` - Announcement API CRUD fetchers
- `src/widgets.ts` - Widget API CRUD fetchers
- `src/usage.ts` - Usage metric and quota verification API endpoints
- `src/mappers.ts` - Transformers between DB rows and frontend view models

Keep this AGENTS.md updated when adding or refactoring files in this directory.
