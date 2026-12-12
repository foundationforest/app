# The connector, as its own Node server (connector/README.md, How we run it). Built from the repo's
# root, which holds the inside it uses:
#
#   docker build -f connector/Dockerfile -t forest-connector .
#   docker run -p 8080:8080 -v forest-connector:/data -e PUBLIC_URL=https://... -e APP_URL=https://... forest-connector
#
# The first stage fetches the standards at STANDARD (./standard.sh, which needs git) and installs
# the production dependencies; the second runs them, as the node user, its key and table in /data.

FROM node:24 AS build
WORKDIR /app
COPY . .
RUN ./standard.sh && npm ci --omit=dev --no-audit --no-fund && rm -rf services host

FROM node:24-slim
WORKDIR /app
COPY --from=build /app /app
RUN mkdir /data && chown node:node /data
USER node
ENV DATA_DIR=/data BIND=0.0.0.0 PORT=8080
EXPOSE 8080
VOLUME /data
CMD ["node", "--disable-warning=ExperimentalWarning", "connector/main.ts"]
