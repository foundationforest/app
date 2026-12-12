#!/usr/bin/env bash
# Fetches foundationforest/shapes at the commit in SHAPES into shapes/ (not committed), then installs
# and builds its package there, format/, @foundationforest/shapes: what a message's body holds and
# checkMessage, which the inside writes and reads message bodies by (inside/bodies.ts). The inside
# depends on it by name through a file: link into shapes/format (package.json), as it does on the
# standards, so run `npm ci` here after this. It imports the package's browser entry, which reads no
# files and runs in Node too. Moving the pin is a one-line change to SHAPES. Needs git, Node and the
# network.
set -euo pipefail
cd "$(dirname "$0")"

dir=shapes repo="${SHAPES_REPO:-https://github.com/foundationforest/shapes}" commit="$(tr -d '[:space:]' < SHAPES)"
if [ ! -d "$dir/.git" ]; then
  git init -q "$dir"
  git -C "$dir" remote add origin "$repo"
fi
if [ "$(git -C "$dir" rev-parse -q --verify HEAD || true)" != "$commit" ]; then
  git -C "$dir" fetch -q --depth 1 origin "$commit"
  git -C "$dir" checkout -q --detach "$commit"
fi
echo "$dir at $commit"

# --include=dev: the package builds itself with TypeScript, a dev dependency, which a build machine in
# production mode (Vercel's) would otherwise leave out.
(cd "$dir/format" && npm ci --include=dev --no-audit --no-fund && npm run build)
