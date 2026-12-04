# Email Package (`packages/email`)

## Scope / Purpose

Transactional email infrastructure managing Resend API integration, outbox persistence, dispatch queue orchestration, and HTML/text email templates.

## Commands

- `npm run test`: Run unit test suite (`vitest run`)

## File Map

- `src/index.ts` - Main package entrypoint
- `src/orchestrator.ts` - Queue processor and email delivery pipeline
- `src/service.ts` - Core transactional email service logic
- `src/transport.ts` - Resend API client transport wrapper
- `src/store.ts` - Email outbox and dispatch log persistence
- `src/types.ts` - Email payload and template interface definitions
- `src/testing.ts` - Mock transport and email test utilities
- `src/templates/` - HTML/Text templates (`account.ts`, `billing.ts`, `collaboration.ts`, `shared.ts`)

Keep this AGENTS.md updated when adding or refactoring files in this directory.
