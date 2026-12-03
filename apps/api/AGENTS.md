# API Worker App (`apps/api`)

## Scope / Purpose
Central backend service deployed as a Cloudflare Worker. Handles authentication, Stripe webhooks/checkout, organization collaborators, turnstile security, and email dispatches.

## Commands
- `npm run dev`: Start local worker environment (`wrangler dev`)
- `npm run build`: Typecheck TypeScript (`tsc --build`)
- `npm run deploy`: Deploy worker to Cloudflare (`wrangler deploy`)
- `npm run test`: Run unit & integration test suite (`vitest run`)

## File Map
- `src/index.ts` - Cloudflare Worker fetch dispatcher entrypoint
- `src/router.ts` - HTTP request routing & handler mapping
- `src/auth.ts` - JWT and session auth middleware
- `src/billing.ts` - Stripe billing routes (subscription/PAYG handlers)
- `src/webhook.ts` - Stripe webhook endpoint (signature-verified subscription reconciliation)
- `src/collaborators.ts` - Organization collaboration & RBAC endpoints
- `src/email.ts` - Transactional email route handlers
- `src/admin.ts` - Internal admin API endpoints
- `src/turnstile.ts` - Cloudflare Turnstile anti-bot verification

Keep this AGENTS.md updated when adding or refactoring files in this directory.
