# The connector, as its own Node server (connector/README.md, How we run it). Built from the repo's
# root, which holds the inside it uses:
#
#   docker build -f connector/Dockerfile -t forest-connector .
#   docker run -p 8080:8080 -v forest-connector:/data -e PUBLIC_URL=https://... -e APP_URL=https://... forest-connector
#
# Node's official image from Google's Docker Hub mirror, as our services take it: Docker Hub's pull
# limit failed their builds. The first stage fetches the standards at STANDARD and the host's client
# at SERVICES (./standard.sh, which needs git), the shapes at SHAPES (./shapes.sh), and installs the
# production dependencies. The second takes only what the connector runs: its own files, the inside
# and the host's client it sits beside, the two standard packages it imports (keys and hosts, each
# built), the shapes package the inside writes and reads message bodies by (built; it depends on
# nothing) and the production dependencies; then loads every file the connector imports, and the
# inside's bodies, which the message tools will, so a file left out fails the build, not the start.
# It runs as the node user, its key and table in /data, which is its alone (0700, set again at every
# start: connector/server.ts).

FROM mirror.gcr.io/library/node:24.23.0-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY STANDARD SERVICES SHAPES standard.sh shapes.sh package.json package-lock.json ./
RUN ./standard.sh && ./shapes.sh && npm ci --omit=dev --no-audit --no-fund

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
COPY --from=build /app/shapes/format/package.json shapes/format/
COPY --from=build /app/shapes/format/dist shapes/format/dist/
COPY --from=build /app/host host/
COPY inside/ inside/
COPY connector/ connector/
RUN node --disable-warning=ExperimentalWarning --input-type=module -e "await import('/app/connector/server.ts'); await import('/app/connector/http.ts'); await import('/app/inside/bodies.ts')" \
  && mkdir -m 0700 /data && chown node:node /data
USER node
ENV DATA_DIR=/data BIND=0.0.0.0 PORT=8080
EXPOSE 8080
VOLUME /data
CMD ["node", "--disable-warning=ExperimentalWarning", "connector/main.ts"]
