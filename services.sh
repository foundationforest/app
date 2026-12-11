#!/usr/bin/env bash
# For the tests only: fetches foundationforest/services at the commit in SERVICES into services/
# (not committed; ./standard.sh may have fetched it already, for host-next's client), then the
# standards at the commit services' own STANDARD_NEXT names into services/standard-next/, where
# host-next and verifier-next link to them, and installs and builds there the four packages they
# use, keys, hosts, conversations and verifiers; then installs host-next and verifier-next. The tests
# run both from there on loopback, as their own tests do: host-next with credits from its own client
# (test/host-next.ts), verifier-next with its own stand-ins for Didit and Stripe
# (test/verifier-next.ts). The app itself imports nothing from services/ but host-next's client,
# which ./standard.sh copies out, and the deploy does not run this. Moving the pin is a one-line
# change to SERVICES. Needs git, Node and the network.
set -euo pipefail
cd "$(dirname "$0")"

# The repo at a commit into a directory: fetched once, moved when the commit changes.
pinned() {
  local dir="$1" repo="$2" commit="$3"
  if [ ! -d "$dir/.git" ]; then
    git init -q "$dir"
    git -C "$dir" remote add origin "$repo"
  fi
  if [ "$(git -C "$dir" rev-parse -q --verify HEAD || true)" != "$commit" ]; then
    git -C "$dir" fetch -q --depth 1 origin "$commit"
    git -C "$dir" checkout -q --detach "$commit"
  fi
  echo "$dir at $commit"
}

pinned services "${SERVICES_REPO:-https://github.com/foundationforest/services}" "$(tr -d '[:space:]' < SERVICES)"
pinned services/standard-next "${STANDARD_REPO:-https://github.com/foundationforest/standards}" "$(tr -d '[:space:]' < services/STANDARD_NEXT)"
# keys first: hosts imports it, and conversations and verifiers both.
(cd services/standard-next && npm ci --include=dev --no-audit --no-fund -w keys -w hosts -w conversations -w verifiers --include-workspace-root && npm run build -w keys && npm run build -w hosts && npm run build -w conversations && npm run build -w verifiers)
(cd services/host-next && npm ci --no-audit --no-fund)
(cd services/verifier-next && npm ci --no-audit --no-fund)
