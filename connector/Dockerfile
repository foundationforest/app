# The connector, as its own Node server (connector/README.md, How we run it). Built from the repo's
# root, which holds the inside it uses:
#
#   docker build -f connector/Dockerfile -t forest-connector .
#   docker run -p 8080:8080 -v forest-connector:/data -e PUBLIC_URL=https://... -e APP_URL=https://... forest-connector
#
# Node's official image from Google's Docker Hub mirror, as our services take it: Docker Hub's pull
# limit failed their builds. The first stage fetches the standards at STANDARD, the host's client at
# SERVICES and the shapes' check and files at SHAPES (./standard.sh, which needs git), and installs
# the production dependencies. The second takes only what the connector runs: its own files, the
# inside, the host's client and the shapes' check and files it sits beside, the four standard
# packages it imports (keys, hosts, conversations and verifiers, each built) and the production
# dependencies; then loads every file the connector imports, and the verifiers package and
# snarkjs, which load only when a proof is first checked, so a file left out fails the build, not a
# call. It runs as the node user, its key and table in /data, which is its alone (0700, set again
# at every start: connector/server.ts).

FROM mirror.gcr.io/library/node:24.23.0-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY STANDARD SERVICES SHAPES standard.sh package.json package-lock.json ./
RUN ./standard.sh && npm ci --omit=dev --no-audit --no-fund

FROM mirror.gcr.io/library/node:24.23.0-bookworm-slim
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules/
COPY --from=build /app/standard/keys/package.json standard/keys/
COPY --from=build /app/standard/keys/dist standard/keys/dist/
COPY --from=build /app/standard/keys/node_modules standard/keys/node_modules/
COPY --from=build /app/standard/hosts/package.json standard/hosts/
COPY --from=build /app/standard/hosts/dist standard/hosts/dist/
COPY --from=build /app/standard/hosts/node_modules standard/hosts/node_modules/
COPY --from=build /app/standard/conversations/package.json standard/conversations/
COPY --from=build /app/standard/conversations/dist standard/conversations/dist/
COPY --from=build /app/standard/conversations/node_modules standard/conversations/node_modules/
COPY --from=build /app/standard/verifiers/package.json standard/verifiers/
COPY --from=build /app/standard/verifiers/dist standard/verifiers/dist/
COPY --from=build /app/host host/
COPY --from=build /app/format format/
COPY inside/ inside/
COPY connector/ connector/
RUN node --disable-warning=ExperimentalWarning --input-type=module -e "await import('/app/connector/server.ts'); await import('/app/connector/http.ts'); await import('@foundationforest/verifiers'); await import('snarkjs')" \
  && mkdir -m 0700 /data && chown node:node /data
USER node
ENV DATA_DIR=/data BIND=0.0.0.0 PORT=8080
EXPOSE 8080
VOLUME /data
CMD ["node", "--disable-warning=ExperimentalWarning", "connector/main.ts"]
