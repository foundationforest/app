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
# packages are the app's own, from standard/. From there too the verifier's list of codes,
# verifier/src/codes.ts, into verifier/codes.ts (not committed). Last, the shapes' one file of code,
# format/src/shapes.ts in foundationforest/shapes at the commit in SHAPES, into format/shapes.ts (not
# committed): it imports nothing, and the inside checks message bodies with its checkMessage
# (inside/bodies.ts). With it, the shapes' own files as one JSON, format/files.json (not committed):
# directory.json, labels.json, lists.json and each market file the directory lists, as the format's
# fromFiles takes them, for the inside to import (inside/markets.ts), so nothing is fetched while the
# app runs. Moving a pin is a one-line change to STANDARD, SERVICES or SHAPES. Needs git, Node and
# the network.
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
# The verifier's codes, every one it answers, the list it keeps for apps to import as it is: it
# imports nothing (inside/check-codes.ts).
mkdir -p verifier
cp services/verifier/src/codes.ts verifier/codes.ts
echo "verifier/codes.ts from services at $(tr -d '[:space:]' < SERVICES)"

pinned shapes "${SHAPES_REPO:-https://github.com/foundationforest/shapes}" "$(tr -d '[:space:]' < SHAPES)"
mkdir -p format
cp shapes/format/src/shapes.ts format/shapes.ts
node -e '
const { readFileSync, writeFileSync } = require("node:fs")
const at = (file) => JSON.parse(readFileSync(`shapes/${file}`, "utf8"))
const directory = at("directory.json")
const markets = directory.markets.map(({ name }) => at(`markets/${name}.json`))
writeFileSync("format/files.json", JSON.stringify({ directory, labels: at("labels.json"), lists: at("lists.json"), markets }))
'
echo "format/shapes.ts and format/files.json from shapes at $(tr -d '[:space:]' < SHAPES)"
