# Task: Decide whether to build an in-app notification inbox

- **Difficulty:** small
- **Status:** blocked on product decision

## Context

Payment-failure and PAYG email/dashboard alerts are covered by `plan:billing-self-service`
and `plan:payg-execution-loop`. A central in-app inbox is a separate feature.

## Decision needed

Confirm whether users need an in-app inbox beyond those existing delivery paths. If yes,
define the initial event types, read/unread behavior, retention, and available actions before
creating an implementation story. Reuse the current notification store only if its semantics
fit the chosen behavior.

## Acceptance

- Record an explicit yes/no decision in the email/notification spec.
- If yes, create a bounded implementation story; if no, remove this blocked task after review.
