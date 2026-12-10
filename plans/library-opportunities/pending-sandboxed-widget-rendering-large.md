# Story: Investigate iframe isolation for custom widget CSS

- **Epic:** `plan:library-opportunities`
- **Difficulty:** large

## Goal

Determine whether isolated iframe rendering is feasible and proportionate as the stronger boundary for collaborator-authored CSS.

## Scope

- Document the current host-page effects, embed contract, sizing behavior, and interactions that depend on rendering in the host document.
- Prototype a sandboxed iframe path and evaluate style isolation, content sizing, accessibility, responsive behavior, browser support, and embed performance.
- Define the required sandbox permissions and message contract with strict origin/source checks if communication is needed.
- Keep server-side CSS filtering as defense-in-depth; do not claim that a parser or sanitizer provides isolation.
- Do not ship the rendering change until the prototype and threat model are reviewed.

## Acceptance

- A reviewable prototype or technical design demonstrates the isolation boundary and lists product/implementation tradeoffs.
- The design preserves announcement content safety, keyboard/screen-reader access, responsive sizing, and the existing widget install contract, or records explicit required changes.
- Sandbox permissions are minimal, and any frame messages are validated by expected source, origin, and schema.
- The user decides whether the isolation benefit justifies the migration before production implementation proceeds.
- If adopted, update `architecture.md` and `plans/features/embed-ux.md` / `plans/features/security.md` with the final behavior.
