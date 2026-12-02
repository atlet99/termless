# ── Stage 1: Build ──────────────────────────────────────────────────────────
FROM node:24-alpine AS base
ENV CI=true COREPACK_HOME=/opt/corepack COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable

FROM base AS build
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile && pnpm turbo run build --filter=@termless/api...

# ── Stage 2: Runtime ────────────────────────────────────────────────────────
FROM base AS runtime

RUN apk add --no-cache tmux sudo util-linux curl git bash

# Install ttyd
RUN curl -fsSL "https://github.com/tsl0922/ttyd/releases/download/1.7.7/ttyd.$(uname -m)" \
    -o /usr/local/bin/ttyd && chmod +x /usr/local/bin/ttyd

# Install opencode and claude code
RUN npm install -g @anthropic-ai/claude-code 2>/dev/null || true && \
    curl -fsSL https://opencode.ai/install | bash 2>/dev/null || true

WORKDIR /app

# shortcut: ships dev dependencies too (prisma CLI and tsx run migrations and seed), prune when image size matters
COPY --from=build /app ./
ENV PATH=/app/node_modules/.bin:$PATH

RUN addgroup -g 1001 termless-api && \
    adduser -D -u 1001 -G termless-api termless-api && \
    mkdir -p /workspace && chown termless-api:termless-api /workspace

USER termless-api
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --retries=6 \
  CMD curl -f http://127.0.0.1:3000/ready || exit 1

ENTRYPOINT ["bash", "/app/infra/docker/api-entrypoint.sh"]
CMD ["node", "apps/api/dist/index.js"]
