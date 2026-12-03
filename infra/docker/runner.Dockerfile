FROM node:24-bookworm-slim AS base
ENV CI=true COREPACK_HOME=/opt/corepack COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable

FROM base AS build
# node-pty compiles from source on Linux
RUN apt-get update && apt-get install -y --no-install-recommends g++ make python3 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile && pnpm turbo run build --filter=@termless/runner...
# pnpm keeps dev dependencies of an existing install, so it starts from an empty node_modules
RUN find . -name node_modules -type d -prune -exec rm -rf '{}' + \
    && pnpm install --prod --frozen-lockfile --filter=@termless/runner...

FROM base AS runtime
COPY --from=docker:cli /usr/local/bin/docker /usr/local/bin/docker
WORKDIR /app
COPY --from=build /app ./
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=5s --retries=6 \
  CMD node -e "fetch('http://127.0.0.1:3001/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "apps/runner/dist/index.js"]
