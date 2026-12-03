# ── Stage 1: Build ──────────────────────────────────────────────────────────
FROM node:24-alpine AS base
ENV CI=true COREPACK_HOME=/opt/corepack COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable

FROM base AS build
WORKDIR /app
COPY . .
# node-pty (runner only) needs a compiler this image does not have
# One download cache for all images: a package is fetched once, also after the lockfile changes
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
    pnpm install --frozen-lockfile --store-dir=/pnpm-store --network-concurrency=8 --fetch-retries=5 --filter='!@termless/runner' && pnpm turbo run build --filter=@termless/api...
# Only what runs: the server, plus the prisma CLI and tsx for migrations and the seed.
# pnpm keeps dev dependencies of an existing install, so it starts from an empty node_modules
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
    find . -name node_modules -type d -prune -exec rm -rf '{}' + \
    && pnpm install --prod --prefer-offline --frozen-lockfile --store-dir=/pnpm-store --network-concurrency=8 --fetch-retries=5 --filter=termless --filter=@termless/api...

# ── Stage 2: Runtime ────────────────────────────────────────────────────────
FROM base AS runtime

RUN apk add --no-cache curl bash

WORKDIR /app

COPY --from=build /app ./
ENV PATH=/app/node_modules/.bin:$PATH

RUN addgroup -g 1001 termless-api && \
    adduser -D -u 1001 -G termless-api termless-api && \
    mkdir -p /data/recordings && chown -R termless-api:termless-api /data

USER termless-api
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --retries=6 \
  CMD curl -f http://127.0.0.1:3000/ready || exit 1

ENTRYPOINT ["bash", "/app/infra/docker/api-entrypoint.sh"]
CMD ["node", "apps/api/dist/index.js"]
