# Story: Per-widget approved embed websites

- **Epic:** `plan:release-1.1-payg`

Owners can set up to 20 exact approved websites. The Worker denies unmatched and missing website headers before billing and returns a notice for the site maintainer. An empty list allows included views. PAYG overage requires an approved website. See [embed protection](../features/security.md#approved-embed-websites).

## Acceptance

- The owner can edit and widget editors can view the approved list safely.
- Valid embeds on approved domains serve content. Copied and unverifiable embeds display an actionable warning and record zero views.
- The runtime keeps the approved list out of every public payload. Config updates invalidate the edge snapshot.
- Deployed dev tests verify denied and approved embeds alongside capped PAYG. Production deploys only after tests and migration checks pass.
