# Story: Validate API boundary data at runtime

- **Epic:** `plan:library-opportunities`
- **Difficulty:** medium

## Goal

Catch malformed request bodies and unexpected upstream JSON shapes before they reach business logic that currently trusts TypeScript casts.

## Scope

- Evaluate Valibot or a comparable runtime schema library for the Cloudflare API worker.
- Start with authenticated request bodies parsed in `apps/api/src/index.ts`; derive TypeScript types from schemas where practical.
- Identify the smallest set of external responses whose shape protects security, billing, or data integrity, and validate those at the boundary.
- Return stable client errors for invalid requests and safe server errors for invalid upstream data; do not expose secrets or raw provider payloads.
- Keep validation out of the public widget loader unless a concrete runtime need justifies its bundle cost.

## Acceptance

- Every API JSON request body in scope is checked at runtime before handlers consume it.
- Malformed JSON and structurally invalid payloads return the documented 4xx response without partial side effects.
- Selected external response schemas reject malformed data with typed, sanitized errors.
- Tests cover valid input, missing fields, wrong types, and invalid enum/range values.
- Relevant API/security specs describe the resulting validation contract.
