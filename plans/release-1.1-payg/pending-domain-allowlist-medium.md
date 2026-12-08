# Story: Per-widget embed domain allowlist

- **Epic:** `plan:release-1.1-payg`
- **Difficulty:** medium
- **Urgency:** medium — 1.1, right after launch (decided 2026-12-02)

## Problem

Anyone who knows a widget ID can embed it anywhere or script traffic against it, inflating the owner's view count to burn their included allowance and push them toward their cap (griefing). The spending cap bounds financial damage but the owner still pays for attacker traffic up to the cap.

## Design (decided)

- **Optional per-widget allowlist, empty = open.** Zero onboarding friction by default; owners who care opt in. Never mandatory.
- **Enforcement:** the widget runtime compares the request `Referer`/`Origin` host against the widget's allowed domains; non-matching browser embeds get the unavailable/blocked response and are **not billable**.
- **Honest limitation (must be documented in UI copy + spec):** server-side scripted requests don't send Referer, so determined attackers bypass this. It stops casual hotlinking/griefing and unauthorized embedding — it is not a complete anti-fraud control. The spending cap remains the backstop.
- **Storage:** `allowedDomains: string[]` (or null) in widget config JSONB — same pattern as `maxItems`; no new column.

## Scope

- `packages/types` — config shape + normalization (lowercase, strip protocol/path, support `*.example.com` wildcards? — decide in implementation; simplest correct: exact host + optional subdomain wildcard)
- `apps/widget-runtime` — extraction + matching + non-billable blocked response
- `apps/dashboard` — widget Settings → General input (comma-separated domains; never the designer), with honest helper text about the Referer limitation
- Fraud interaction: blocked requests should not count toward per-IP fraud signals in a way that punishes legitimate owners

## UI reference

`plans/ui-overhaul/mockup/widget-settings.html` shows the existing “Allowed websites” control and domain-lock copy. Align the implemented settings copy with the server-side behavior in this story.

## Acceptance

- Empty/unset allowlist → open behavior unchanged (backward compatible)
- Configured allowlist → non-matching embeds blocked, not billable, owners see clear copy; matching embeds unaffected
- UI copy states the Referer limitation honestly
- Unit + runtime tests cover: open default, exact match, subdomain behavior, missing Referer, case normalization
- Living specs updated: `plans/features/security.md`, `plans/features/database.md`
- `npm run typecheck && npm run lint && npm run test:run` green
