#!/usr/bin/env bash
# For the tests only: fetches foundationforest/services at the commit in SERVICES into services/
# (not committed; ./standard.sh may have fetched it already, for the host's client), then runs its
# own standard.sh, which fetches the standards at the commit services' own STANDARD names into
# services/standard/ and builds them, with the shapes at services' own SHAPES for the index, and
# installs the host, the verifier, the index and notify. The tests run all four from there on
# loopback, as their own tests do: the host with credits from its own client (test/host.ts), the
# verifier with its own stand-ins for Didit and Stripe (test/verifier.ts), the index reading the host
# (test/index.ts), and notify with its own stand-in for Resend, the host pinging it (test/notify.ts).
# The app itself imports nothing from services/ but the host's client, which
# ./standard.sh copies out, and the deploy does not run this. Moving the pin is a one-line change to
# SERVICES. Needs git, Node and the network.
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
(cd services && ./standard.sh)
(cd services/host && npm ci --no-audit --no-fund)
(cd services/verifier && npm ci --no-audit --no-fund)
(cd services/index && npm ci --no-audit --no-fund)
(cd services/notify && npm ci --no-audit --no-fund)
