#!/usr/bin/env bash
# The story (test/story/story.test.ts): two strangers through getting in, the face check, a market
# profile, a listing found at the index, a conversation with a handshake, a review that counts at
# the index, the reviewer's proofs on the index's lists, and the review's rating in its search. By
# default against every repo's main together, not the pins, so a break where two repos meet shows
# before a pin moves:
#
#   ./story.sh          # standards, shapes and services at their main, the app as it is here
#   ./story.sh pins     # the same story at STANDARD, SERVICES and SHAPES, and services' own pins
#
# For mains it copies this checkout's files (tracked, and new ones not ignored) into .mains/ (not
# committed), writes each repo's main commit there into STANDARD, SERVICES and SHAPES, and into
# services' own STANDARD and SHAPES, so the host, the verifier and the index run on the same
# standards and shapes as the app; then ./standard.sh and ./services.sh there, the index installed
# beside them, npm ci, and the story. Mains move, so a run says which commits it ran. Not in CI: a
# run on main is a check before a pin moves, not a gate on this repo. Needs git, Node 24 and the
# network.
set -euo pipefail
cd "$(dirname "$0")"

mode="${1:-mains}"
app=$(git rev-parse --short HEAD)
case "$mode" in
  mains)
    main() { git ls-remote "https://github.com/foundationforest/$1" refs/heads/main | cut -f1; }
    standard=$(main standards)
    services=$(main services)
    shapes=$(main shapes)
    mkdir -p .mains
    git ls-files -z --cached --others --exclude-standard | tar --null -T - -cf - | tar -xf - -C .mains
    cd .mains
    echo "$standard" > STANDARD
    echo "$services" > SERVICES
    echo "$shapes" > SHAPES
    # services' own pins are written over below: put them back, so its checkout can move.
    [ -d services/.git ] && git -C services checkout -q -- .
    ;;
  pins) ;;
  *) echo "usage: ./story.sh [mains|pins]" >&2; exit 2 ;;
esac

./standard.sh
if [ "$mode" = mains ]; then
  cp STANDARD services/STANDARD
  cp SHAPES services/SHAPES
fi
./services.sh
(cd services/index && npm ci --no-audit --no-fund)
npm ci --no-audit --no-fund

echo "story at app $app, standards $(cut -c1-7 STANDARD), services $(cut -c1-7 SERVICES) (its standards $(cut -c1-7 services/STANDARD), shapes $(cut -c1-7 services/SHAPES)), shapes $(cut -c1-7 SHAPES)"
node --disable-warning=ExperimentalWarning --test --test-reporter=spec test/story/story.test.ts
