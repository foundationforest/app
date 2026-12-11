#!/usr/bin/env bash
# For the tests only: fetches foundationforest/services at the commit in SERVICES into services/
# (not committed), then the standards at the commit services' own STANDARD_NEXT names into
# services/standard-next/, where host-next links to them, and installs and builds there the three
# packages host-next uses, keys, hosts and conversations; then installs host-next. The tests run
# host-next from there on loopback, as its own tests do, with credits from its own client
# (test/host-next.ts). The app itself never imports from services/, and the deploy does not run
# this. Moving the pin is a one-line change to SERVICES. Needs git, Node and the network.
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
# keys first: hosts imports it, and conversations both.
(cd services/standard-next && npm ci --include=dev --no-audit --no-fund -w keys -w hosts -w conversations --include-workspace-root && npm run build -w keys && npm run build -w hosts && npm run build -w conversations)
(cd services/host-next && npm ci --no-audit --no-fund)
