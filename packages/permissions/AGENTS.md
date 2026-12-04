# Permissions Package (`packages/permissions`)

## Scope / Purpose

Universal Role-Based Access Control (RBAC) package defining permissions and evaluating access rights across AnnounceIt roles.

## Commands

- `npm run test`: Run unit test suite (`vitest run`)

## File Map

- `src/index.ts` - Main entrypoint exporting `hasPermission` evaluator and helper routines
- `src/matrix.ts` - Master RBAC matrix mapping roles (`owner`, `editor`, `announcement_manager`, `viewer`) to explicit permission sets

Keep this AGENTS.md updated when adding or refactoring files in this directory.
