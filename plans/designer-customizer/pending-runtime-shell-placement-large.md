# Story: Runtime shell placement Stage 2

- **Epic:** `plan:designer-customizer`
- **Difficulty:** large

## Open rulings required first

1. When switching inline → shell placement, what happens to the pasted snippet/setup flow?
2. If multiple widgets claim the same bar/corner position, who wins?
3. How do dismissal memory, frequency caps, collision handling, and device rules interact?
4. Which widget types may use which shell positions?

## Scope after rulings

Implement AnnounceIt-controlled top bar, bottom bar, and floating corner shells with truthful previewing inside a simulated host page. Add runtime shell mounting/positioning, accessibility, collision behavior, payload constraints, migration guidance, and tests. Stage 3 behavior depth remains separate unless explicitly ruled into scope.

## Acceptance

- [ ] Shell positions are type-aware and truthfully previewed, including fixed/viewport behavior.
- [ ] Install/setup copy accurately explains any snippet or placement migration.
- [ ] Collisions and dismissal behavior match explicit owner rulings.
- [ ] Public embeds preserve accessibility, performance, payload, and billing invariants.
