#!/usr/bin/env bash
# Pre-push validation gate (install: cp scripts/pre-push.sh .git/hooks/pre-push)
#
# Hard local replacement for GitHub branch protection (unavailable on the free
# plan for private repos). Runs the full npm run verify gate before pushing main.
# Bypass with --no-verify or SKIP_PREPUSH=1 when needed.

set -euo pipefail

[[ "${SKIP_PREPUSH:-}" = "1" ]] && exit 0

pushing_main=0
while read -r local_ref local_oid remote_ref remote_oid; do
  if [[ "$remote_ref" = "refs/heads/main" ]] || [[ "$local_ref" = "refs/heads/main" ]]; then
    pushing_main=1
  fi
done

[[ "$pushing_main" = "0" ]] && exit 0

if ! command -v npm >/dev/null 2>&1; then
  if [[ -x /tmp/node-runtime/bin/npm ]]; then
    export PATH="/tmp/node-runtime/bin:$PATH"
  else
    echo "pre-push: npm not found on PATH; skipping validation (push NOT blocked)" >&2
    exit 0
  fi
fi

echo "pre-push: validating before push to main (skip with --no-verify)"

npm run verify

echo "pre-push: validation passed"
