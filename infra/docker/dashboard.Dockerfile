# ── Stage 1: Dependencies ────────────────────────────────────────────────────
FROM node:24-alpine AS base
ENV CI=true COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable

# ── Stage 2: Build ──────────────────────────────────────────────────────────
FROM base AS build
WORKDIR /app
COPY . .
# One download cache for all images: a package is fetched once, also after the lockfile changes
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
    pnpm install --frozen-lockfile --store-dir=/pnpm-store --network-concurrency=8 --fetch-retries=5 --filter='!@termless/runner' && pnpm turbo run build --filter=@termless/dashboard...

# ── Stage 3: Serve ──────────────────────────────────────────────────────────
FROM nginx:alpine AS runtime

COPY --from=build /app/apps/dashboard/dist /usr/share/nginx/html

COPY <<'EOF' /etc/nginx/conf.d/default.conf
server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    # The page names the hashed files of one build: always ask whether it changed
    location / {
        try_files $uri $uri/ /index.html;
        add_header Cache-Control "no-cache";
    }

    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml text/javascript image/svg+xml;
}
EOF

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:80/ || exit 1
