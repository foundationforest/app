#!/usr/bin/env bash
# Fetches foundationforest/standards at the commit in STANDARD into standard/ (not committed), then
# installs and builds there only the five packages the app uses, keys, hosts, verifiers, indexes and
# conversations (the standards' root is an npm workspace). The proofs' setup files are committed in
# the standards, in verifiers/ and indexes/ (proof/<name>/setup/), so this fetch brings them too: the
# build takes them from standard/ as they are (vite.config.ts, test-page/proofs/setups.ts). The inside depends on them by their
# names, @foundationforest/keys and so on, through file: links into standard/ (package.json), as
# services' host does, so run `npm ci` here after this. Then it takes the host's own client, the
# buyer's side of credits at a host (host/client/client.ts), from foundationforest/services at the
# commit in SERVICES, into host/client.ts (not committed): the inside imports it from there, so its
# packages are the app's own, from standard/. Last, the shapes' one file of code,
# format/src/shapes.ts in foundationforest/shapes at the commit in SHAPES, into format/shapes.ts (not
# committed): it imports nothing, and the inside checks message bodies with its checkMessage
# (inside/bodies.ts). Moving a pin is a one-line change to STANDARD, SERVICES or SHAPES. Needs git,
# Node and the network.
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
# first: hosts and verifiers import it, and conversations both; indexes imports all three.
(cd standard && npm ci --include=dev --no-audit --no-fund -w keys -w hosts -w verifiers -w indexes -w conversations --include-workspace-root && npm run build -w keys && npm run build -w hosts && npm run build -w verifiers && npm run build -w indexes && npm run build -w conversations)

# The same checkout ./services.sh uses for the tests, so it is fetched once.
pinned services "${SERVICES_REPO:-https://github.com/foundationforest/services}" "$(tr -d '[:space:]' < SERVICES)"
mkdir -p host
cp services/host/client/client.ts host/client.ts
echo "host/client.ts from services at $(tr -d '[:space:]' < SERVICES)"

pinned shapes "${SHAPES_REPO:-https://github.com/foundationforest/shapes}" "$(tr -d '[:space:]' < SHAPES)"
mkdir -p format
cp shapes/format/src/shapes.ts format/shapes.ts
echo "format/shapes.ts from shapes at $(tr -d '[:space:]' < SHAPES)"
