# Agent Guidelines for Termless

## Toolchain

- **Node.js**: 24.x (via `.nvmrc` + Makefile auto-switch)
- **pnpm**: 11.2.1 (via corepack)
- **Biome 2.x**: formatter + linter
- **ESLint 10**: specialized rules only

## Essential Make Commands

### Setup & Environment
```bash
make setup          # Full initial project setup (install + db + license)
make install          # Install dependencies
make check-env        # Verify required ENV variables
make version          # Show tool versions
```

### Code Quality
```bash
make check-all      # Run ALL checks: lint, typecheck, i18n, license, peers
make fix-all        # Auto-fix all fixable issues (lint-fix + license-fix)
make lint           # ESLint + Biome check
make lint-fix       # Auto-fix ESLint + Biome
make typecheck      # TypeScript type checking
make biome          # Biome check only
make format         # Biome format only
make peers-check    # Check peer dependency issues
make i18n-check     # Check i18n locale key integrity
make license-check  # Check license headers
make license-fix    # Fix license headers to canonical form
```

### Development
```bash
make dev            # Start dev servers (API + Dashboard)
make up             # Start services (production mode)
make up-dev         # Start services (dev mode with hot reload)
make down           # Stop all services
make backup         # Back up database, recordings and home volumes
make logs           # Follow logs
```

### Database
```bash
make db-migrate     # Apply Prisma migrations
make db-generate    # Regenerate Prisma Client
make db-seed        # Seed database
make db-studio      # Open Prisma Studio
make db-reset       # Reset database (deletes all data)
```

### CI Pipeline
```bash
make ci             # Full CI: lint, typecheck, test, openapi-ci
make test           # Run unit tests
make e2e            # Browser checks on a throwaway stack
make openapi-ci     # OpenAPI validation
```

### Local stack and server
```bash
make local-up        # Local stack on http://localhost:8080 (own .env.local)
make local-password  # Its admin password, to the clipboard
make local-down      # Stop it (local-reset removes data)
make images-clean    # Remove replaced and shipped images of this project
make ship            # Build here, send over SSH, deploy to the server from .env
make admin-password  # Server admin password, to the clipboard
make server-backup   # Back up the server and keep a copy here (docs/reliability.md)
```

## Daily Workflow

1. `make check-all` — before commits
2. `make fix-all` — to auto-fix issues
3. `make dev` — during development

## Node Version

Makefile automatically switches to the version in `.nvmrc` via nvm. No manual `nvm use` needed.

## pnpm Overrides

All `@typescript-eslint/*` packages are forced to v8 for ESLint 10 compatibility via `.npmrc`.

## Authentication

better-auth, configured in `apps/api/src/auth/` and called from our `/auth/*` routes; its handler
and admin plugin stay out (`docs/auth-migration.md`). `sh hack/test-db.sh` tests it on PostgreSQL.

## Isolation of user containers

- Role OPERATOR or ADMIN gets `sudo` inside the own container; changing the role replaces the
  container, `$HOME` survives, `~/.termless/setup.sh` runs on creation to restore packages.
- In compose, containers reach the internet only through `infra/egress`: every public address by
  default, `EGRESS_POLICY=allowlist` limits it; private networks are refused. Docker 28+ is
  required.
- Without Docker `userns-remap`, root in a `sudo` container is the host's uid 0 with reduced
  capabilities: enable remapping or gVisor (`WORKSPACE_RUNTIME`) before inviting outsiders.
- `make backup` / `make restore BACKUP=backups/<dir>`; `.env` is not part of a backup.
- `make verify-isolation` checks a running stack. Details and host hardening: `docs/isolation.md`.
- Library behaviour the code depends on is recorded in `docs/library-notes.md`.

## Deployment

`make deploy-check` / `make deploy` run the Ansible role in `runners/` against the server from
`.env` (`REMOTE_*`). `make ship` builds the images locally and sends them over SSH. Never commit server addresses or
credentials. See `docs/deployment.md`.

## External Dependencies

- **Docker** — `apps/runner` starts one terminal container per user from
  `infra/docker/workspace.Dockerfile`. It owns the Docker socket (root on the host): only the API
  may reach it, authenticated by `RUNNER_TOKEN`.
- For `make dev` build the image once:
  `docker build -f infra/docker/workspace.Dockerfile -t termless-workspace:latest .`
  and export `RUNNER_TOKEN` for both the API and the runner.