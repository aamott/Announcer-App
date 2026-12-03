# Customer Dashboard App (`apps/dashboard`)

## Scope / Purpose

Customer-facing management SPA built with Vite, React, and React Router. Provides interfaces for widget management, announcement editing, analytics, billing settings, and team collaboration.

## Commands

- `npm run dev`: Start Vite development server
- `npm run build`: Typecheck (`tsc --build`) and build bundle (`vite build`)
- `npm run preview`: Preview production build
- `npm run test`: Run unit test suite (`vitest run`)

## File Map

- `src/main.tsx` & `src/App.tsx` - App entrypoint and top-level shell
- `src/index.css` - Tailwind entrypoint importing the shared `@announceit/ui/app.css` theme/tokens bundle and registering app sources
- `src/routing/` - React Router configuration and protected route tree
- `src/pages/` - Primary views (Overview, Content, Widgets, Analytics, Billing, Account)
- `src/pages/widget/` - Single widget management tabs (Overview, Content, Design, Sharing, Settings)
- `src/widgets/` - Widget management UI, wizard, and visual designer (`designer/`)
- `src/content/` - Announcement editor and list components
- `src/sharing/` - Collaborator invite table and RBAC management UI
- `src/auth/` - Session context (`SessionContext`), route guards (`RequireAuth`), and permission checks (`PermissionGate`)

Keep this AGENTS.md updated when adding or refactoring files in this directory.
