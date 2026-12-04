# Billing Package (`packages/billing`)

## Scope / Purpose

Core Stripe SDK integration engine, checkout session handlers, webhook parsing, and test harness for PAYG billing.

## Commands

- `npm run test`: Run unit test suite (`vitest run`)

## File Map

- `src/index.ts` - Shared billing math utilities, constants, and exports
- `src/stripe.ts` - Stripe SDK integration (customers, checkouts, portals, webhook processing)
- `src/harness.ts` - Test harness for automated billing integration verification

Keep this AGENTS.md updated when adding or refactoring files in this directory.
