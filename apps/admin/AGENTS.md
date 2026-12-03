# AGENTS.md — Admin SPA (`apps/admin`)

Internal administrative SPA for platform operators to inspect users, organizations, and billing status.

## Commands

- **Dev:** `npm run dev` (Vite)
- **Build:** `npm run build` (`tsc --build && vite build`)
- **Test:** `npm run test` (`vitest run`)

## File Map

- `src/index.css`: Tailwind entrypoint importing the shared `@announceit/ui/app.css` theme/tokens bundle and registering app sources
- `src/auth/`: `AdminSessionContext.tsx`, `LoginForm.tsx`, `supabaseClient.ts`
- `src/api/`: `adminLookup.ts` (Calls `apps/api` admin endpoints)
- `src/lookup/`: `LookupPanel.tsx` (Search UI & detail viewer)

> **Maintenance:** Keep this file updated when adding or refactoring components or routes in `apps/admin`.
