#!/usr/bin/env bash
# The cast: made-up test people on the live host, played from the recipe in test/cast/ (its README
# says what it makes and how it is taken down). Needs CAST_SECRET in the environment, Node 24,
# ./standard.sh run (the proofs' setups) and npm ci. Writes to the live host: not in CI.
#
#   ./cast.sh people [size]            # size: cities, 1 to 100 (default 100)
#   ./cast.sh reviews [size]
#   ./cast.sh refresh [size]          # the listings written again where the recipe's words changed
#   ./cast.sh refresh [size] --mix    # every listing written again, markets and cities in turn
#   ./cast.sh prove first|back|rest [size]
#   ./cast.sh close <id,id,…>
#   ./cast.sh unlist <market…>        # the cast's listings in those markets removed, no folder closed
#   ./cast.sh status
#   ./cast.sh greet [size]             # the greeter, until stopped; GREET=off sends nothing
#
# Each takes --workers n (default 6, 3 for prove). Every step skips what is already there, so a step can be run
# again to finish what a stop left undone.
set -euo pipefail
cd "$(dirname "$0")"
if [ -z "${CAST_SECRET:-}" ]; then
  echo "CAST_SECRET is not set: the cast's secret, 64 hex characters." >&2
  exit 1
fi
exec node --disable-warning=ExperimentalWarning test/cast/run.ts "$@"
