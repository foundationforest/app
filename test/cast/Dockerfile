# The greeter (test/cast/README.md, The greeter), as an always-on service. Built from the repo's root:
#
#   docker build -f test/cast/Dockerfile -t forest-greeter .
#   docker run -v forest-greeter:/data -e CAST_SECRET -e GREET=off forest-greeter
#
# Node's official images from Google's Docker Hub mirror, as the connector's image takes them. The
# first stage, on Node's full image, which holds git, runs ./standard.sh (the standards, the host's
# client, the services' checkout and the shapes) and installs the production dependencies. It does
# not run ./services.sh: of services/ the greeter runs only the verifier's secret.ts and ticket.ts,
# which make the top-up's tickets, and they import only packages the app installs. The second
# stage, on the slim image, takes what the greeter runs, then loads every file it imports, so a file
# left out fails the build, not a round. The checks build this image on every pull request
# (.github/workflows/checks.yml).
#
# Its memory and each test person's stock are in /data, which the image does not make: a volume is
# mounted there, or the greeter stops at its start, as one that forgets would greet everyone again.

FROM mirror.gcr.io/library/node:24.23.0-bookworm AS build
WORKDIR /app
COPY STANDARD SERVICES SHAPES standard.sh package.json package-lock.json ./
RUN ./standard.sh && npm ci --omit=dev --no-audit --no-fund

FROM mirror.gcr.io/library/node:24.23.0-bookworm-slim
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules/
COPY --from=build /app/standard standard/
COPY --from=build /app/host host/
COPY --from=build /app/verifier verifier/
COPY --from=build /app/format format/
COPY --from=build /app/services/verifier/src services/verifier/src/
COPY inside/ inside/
COPY test/cast/ test/cast/
COPY cast.sh ./
RUN node --disable-warning=ExperimentalWarning --input-type=module -e "for (const f of ['cities', 'greet', 'greet-credits', 'live', 'places', 'recipe']) await import('/app/test/cast/' + f + '.ts')"
ENV CAST_STATE=/data
# No VOLUME line: Railway refuses a Dockerfile that has one.
CMD ["./cast.sh", "greet"]
