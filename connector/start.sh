#!/bin/sh
# The connector's start in its image (connector/Dockerfile). A platform may mount the volume at
# DATA_DIR as root, as Railway does, while the connector runs as the node user. Started as root, this
# gives DATA_DIR and what it holds to node, then runs the connector as node, with no capability left.
# Started as another user, it runs as that user, and DATA_DIR must be that user's already.
set -eu
if [ "$(id -u)" = 0 ]; then
  mkdir -p "$DATA_DIR"
  chown -R node:node "$DATA_DIR"
  exec setpriv --reuid=node --regid=node --init-groups --inh-caps=-all node --disable-warning=ExperimentalWarning connector/main.ts
fi
exec node --disable-warning=ExperimentalWarning connector/main.ts
