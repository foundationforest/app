#!/usr/bin/env bash
# Fetches foundationforest/standards at the commit in STANDARD into standard/ (not committed), then
# installs and builds there only the three packages the app uses, keys, hosts and conversations (the
# standards' root is an npm workspace). The inside depends on them by their names,
# @foundationforest/keys, @foundationforest/hosts and @foundationforest/conversations, through file:
# links into standard/ (package.json), as services' host-next does, so run `npm ci` here after this.
# Moving the pin is a one-line change to STANDARD. Needs git, Node and the network.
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

pinned standard "${STANDARD_REPO:-https://github.com/foundationforest/standards}" "$(tr -d '[:space:]' < STANDARD)"
# --include=dev and the workspace root: each package builds itself with TypeScript, a dev dependency
# of the root, which a build machine in production mode (Vercel's) would otherwise leave out. keys
# first: hosts imports it, and conversations both.
(cd standard && npm ci --include=dev --no-audit --no-fund -w keys -w hosts -w conversations --include-workspace-root && npm run build -w keys && npm run build -w hosts && npm run build -w conversations)
