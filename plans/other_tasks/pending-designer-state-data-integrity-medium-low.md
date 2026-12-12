# Close designer state and token data-integrity gaps

- **Difficulty:** medium
- **Urgency:** low
- **Source:** 2026-12-09 review triage

## Problem

The designer writes companion CSS state inside a React state updater, couples presentation to a sentence-splitting `cssIssueSummary` contract, never reseeds or remounts when the underlying config changes, and accepts token values that `resolveTokens` later drops silently. Unsafe token values can persist forever while override indicators and rendered output disagree.

## Scope

- Make token mutation state updates pure and derive or commit the paired CSS text at a safe boundary.
- Return structured CSS issue parts from validation and let the component own presentation.
- Choose and implement the external-config policy: key by config revision, reseed only while clean, or surface a deliberate stale-editor state.
- Validate visual token inputs and managed CSS token values against the renderer safety contract, show inline feedback, and decide whether persisted dead overrides are stripped or preserved with a warning.
- Preserve the existing save/CAS behavior and do not weaken renderer sanitization.

## Acceptance

- No side effect occurs inside a React state updater.
- Users can tell when a token value is rejected/dropped instead of seeing an override that silently does nothing.
- Reloaded or externally changed configs cannot be overwritten through an unnoticed stale editor snapshot.
- Tests cover unsafe tokens, code-mode round trips, css issue presentation, and the chosen reseed/stale policy.
- `npm run verify` passes.
