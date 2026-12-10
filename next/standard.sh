#!/usr/bin/env bash
# Fetches foundationforest/standards at the commit in STANDARD into standard/ (not committed), then
# installs and builds it at its root, where it is one npm workspace: `npm run build` there builds each
# of its packages to its dist/. The inside depends on @foundationforest/keys and
# @foundationforest/hosts by those names, through file: links into standard/ (package.json), as
# services' host-next does, so run `npm ci` here after this. Moving the pin is a one-line change to
# STANDARD. Needs git, Node and the network.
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
# --include=dev: each package builds itself with TypeScript, a dev dependency, which a build machine
# in production mode (Vercel's) would otherwise leave out.
(cd standard && npm ci --include=dev --no-audit --no-fund && npm run build)
