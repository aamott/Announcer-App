# Story: Publish and maintain the Claude Code and Codex guide

Epic: `plan:agent-integrations`. Draft during `plan:agent-mcp-pilot`. Publish with `plan:agent-connection-rollout`.

## Source and publication

| Audience | Source and owner |
| --- | --- |
| Site owners | One public quickstart at `/docs/agents/`, with readable HTML and copyable text in the existing dashboard Pages deployment. The feature PR owns its source. The business site and dashboard connection settings link to this page. |
| Connected agents | MCP initialization instructions give the short workflow. Tool descriptions and schemas explain when to call each tool. A built-in resource and prompt share the longer workflow, covering disambiguation, safe retries, and the handoff for review. |
| Developers | Living behavior and authorization in `plans/features/`. MCP tool descriptions and input schemas in code are the machine-readable contract. Keep the guide focused on supported workflows and examples. |
| Operators | `DEPLOYMENT.md` for origins, environment settings, version checks, migrations, rollout, troubleshooting, and rollback. Keep release evidence in the rollout PR. |

Preview the public page through the existing static deploy and publish it without a sign-in requirement or a new docs platform. Use the dashboard's deployed origin initially and preserve the path on any future branded host with a redirect. Keep dev setup and temporary pilot credentials in internal notes. Business-site publishing is limited to adding a link when that site is ready.

## What the quickstart covers

- Prerequisites and verified setup for Claude Code and Codex, including how to connect, pick a widget, grant the minimum access, and revoke it. Explain that the agent runs in the customer's client.
- A copyable GitHub Pages prompt and an equivalent manual walkthrough. Choose an existing widget, add the public snippet once, approve the exact live website hostname if domain restrictions are enabled, and verify the real page after deployment. Show where to keep credentials locally and how to avoid publishing them in the repository or built site.
- Draft from release notes, open the exact dashboard review link, preview, and publish. Explain the distinction between widget installation and content publication. State which widget types and actions are supported.
- Troubleshooting for connection approval, expired access, duplicate widget names, a draft conflict, an inactive widget, and an unapproved website. Link to official client docs for client-wide settings.

## Keeping it current

- A change to a public tool, permissions, endpoint URL, or setup workflow updates the quickstart, affected spec, and tests in the same PR. The reviewing developer owns the update. Link to the canonical guide from the repo README, the dashboard, and the business site when available.
- Release verification checks the built docs route and links, compares the documented endpoint and tool names to the deployed contract, and runs the copyable setup in clean sessions of both clients. Record versions and verification date in the release evidence. Check the public URL, examples, and revocation instructions after deploy.
- Keep public docs and deploy runbook evergreen. Link from the public guide only to stable public URLs and approved client documentation. Remove status-named story files after release review, with lasting decisions in the feature specs.
