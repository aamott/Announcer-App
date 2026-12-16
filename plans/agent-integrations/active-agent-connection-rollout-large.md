# Story: Add browser authorization and roll out the integration

Epic: `plan:agent-integrations`. Start after `plan:agent-mcp-pilot`. Ship with `plan:agent-integration-docs`.

## Provider decision

Use Cloudflare's maintained Workers OAuth provider in the existing API Worker. Supabase Auth remains the dashboard identity provider. Supabase-native OAuth access tokens can also act as the corresponding user at the Data API, so using them directly would require a second enforcement design across every existing browser surface. The Workers provider issues an opaque token for the MCP endpoint alone; the existing private widget grants still control every data operation.

Use dev-only KV for OAuth client registration, token state, and ten-minute consent intents. Only loopback client callbacks are supported in this release. Consent uses the existing authenticated dashboard, which can display the exact selected widgets and can revoke access without sharing browser credentials with the agent. A tool call still makes one database RPC. The provider adds KV reads for token and grant checks; registrations, approvals, and refreshes use bounded KV writes. Monitor these against [Workers KV pricing](https://developers.cloudflare.com/kv/platform/pricing/) before public activation.

## Connection design

- Use browser sign-in and a consent screen showing the client, selected widgets, and requested permissions. Offer read and read-and-draft access. Users can review named connections and revoke them in the dashboard. Widget transfer or deletion must end existing access, including after a transfer back.
- Evaluate the existing identity provider against the current MCP OAuth spec and both real clients. Prefer a maintained authorization provider or supported extension that reuses AnnounceIt accounts. Confirm client registration/discovery, PKCE, exact redirects, resource audience, refresh and revocation behavior, and the ability to record widget consent. Record the chosen provider and operating cost before production changes. Keep the hosted-dev token pilot available while resolving an interoperability gap.
- Map browser authorization to the same connection, widget grants, and data checks as the pilot. Keep issued credentials scoped to the MCP resource and distinct from dashboard credentials. The public launch uses the browser flow. Keep pilot token issuance out of production.
- Validate the two-account boundary, denied consent, missing/changed grants, expiry and refresh, revocation on the next call, mismatched resource audience, transfer, and unlinking. Rerun both clients from clean configuration so the first sign-in path is covered.

## Rollout and acceptance

1. Measure pilot usage and set request limits, response bounds, audit and retry retention based on that run. Document the expected Worker and database cost for the reference workflow and a traffic-spike scenario. Keep the integration behind an environment-level switch. Add a release check for redacted logs and rate-limit errors.
2. Apply additive schema migrations in hosted dev before the dependent code. Run `npm run verify`, applicable schema, integration and browser suites, then both real client walkthroughs and the public docs preview. Record the settings, deployment order, monitoring, and rollback under `DEPLOYMENT.md`.
3. Promote validated code through the normal branch path. Apply production schema before dependent deployment. Confirm the production authorization configuration and supported widget types, run an approved internal smoke test, then enable the integration and publish the documentation entry points. Keep dev and production credentials, origins, and data separate.
4. Verify the published guide and revocation on production with a controlled account. If the release needs rollback, switch off MCP, revoke suspect connections if needed, and unlist the setup link until service returns. Dashboard review and public embeds continue through their normal paths.

[MCP authorization specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)

## Hosted development evidence

- Local SQL and hosted API tests verified provider grant binding, single-use approval, resource isolation, denied and cross-account consent, expiry, refresh, and revocation. Abandoned approvals expire after ten minutes and are hidden from the active list until the client redeems the authorization code.
- Claude Code 2.1.301 and Codex CLI 0.177.3 completed browser consent and native token exchange. Codex used its OAuth connection to install a dev widget and draft from release notes. Chromium confirmed the draft stayed private on a real disposable GitHub Pages site, published it from its dashboard review link, and saw the post appear without a second site deployment. Account settings and the public setup guide worked, and the test connections were revoked.
- The native client checks used an already verified dashboard session. A clean local Chromium browser signed in by password, resumed the original consent, and redeemed its code. Headless Turnstile blocked the fresh hosted password UI, and Claude Code had no Anthropic model login for the agent-driven content workflow. Keep the production toggle gated until those live checks and the production configuration are verified.
