FROM node:24-bookworm-slim AS base
ENV CI=true COREPACK_HOME=/opt/corepack COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable

FROM base AS build
# node-pty compiles from source on Linux
RUN apt-get update && apt-get install -y --no-install-recommends g++ make python3 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY . .
# One download cache for all images: a package is fetched once, also after the lockfile changes
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
    pnpm install --frozen-lockfile --store-dir=/pnpm-store --network-concurrency=8 --fetch-retries=5 && pnpm turbo run build --filter=@termless/runner...
# pnpm keeps dev dependencies of an existing install, so it starts from an empty node_modules.
# The root package's dependencies (database tooling for the API) and its postinstall come with
# every filter: they are taken out first. The other versions stay as the lockfile has them
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
    find . -name node_modules -type d -prune -exec rm -rf '{}' + \
    && node -e "const f='package.json',p=require('./'+f);delete p.dependencies;delete p.scripts;require('fs').writeFileSync(f,JSON.stringify(p))" \
    && pnpm install --prod --prefer-offline --no-frozen-lockfile --store-dir=/pnpm-store --network-concurrency=8 --fetch-retries=5 --filter=@termless/runner...

FROM base AS runtime
COPY --from=docker:cli /usr/local/bin/docker /usr/local/bin/docker
WORKDIR /app
COPY --from=build /app ./
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=5s --retries=6 \
  CMD node -e "fetch('http://127.0.0.1:3001/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "apps/runner/dist/index.js"]
