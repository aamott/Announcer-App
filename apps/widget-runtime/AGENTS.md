# Widget Runtime App (`apps/widget-runtime`)

## Scope / Purpose

High-performance edge worker for dynamic widget script embedding and public view tracking. Enforces active subscription status, quota limits, rate limiting, and bot fraud detection.

## Commands

- `npm run dev`: Start local worker environment (`wrangler dev`)
- `npm run build`: Typecheck TypeScript (`tsc --build`)
- `npm run deploy`: Deploy worker to Cloudflare (`wrangler deploy`)
- `npm run test`: Run unit & integration test suite (`vitest run`)

## File Map

- `src/index.ts` - Edge worker entrypoint for embed requests & view tracking
- `src/embed.ts` - Dynamic JS embed payload builder & script compiler
- `src/router.ts` - Lightweight HTTP router for embed & impression endpoints
- `src/billing-guard.ts` - Active subscription checking & view quota enforcement
- `src/fraud.ts` - Bot detection, rate limiting, and impression deduplication
- `src/sanitize-css.ts` - Defense-in-depth custom CSS sanitizer (trusted-collaborator model)
- `src/data.ts` & `src/supabase.ts` - Widget data fetching & Supabase integration

Keep this AGENTS.md updated when adding or refactoring files in this directory.
