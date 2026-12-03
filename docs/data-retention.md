# Data retention and deletion

## What is stored

| Data | Where | Protection |
| --- | --- | --- |
| Account: email, name, role, OIDC identity | PostgreSQL | password: argon2id |
| TOTP secret and backup codes | PostgreSQL (`TwoFactor`) | encrypted by better-auth with the auth secret; a used code is removed |
| Login sessions | PostgreSQL (`AuthSession`) | expire after 24 idle hours (`SESSION_TTL_HOURS`); address and user agent are kept |
| Environment variables (API keys) | PostgreSQL | AES-256-GCM with `ENCRYPTION_KEY` |
| API tokens | PostgreSQL | SHA-256 hash only |
| Audit log: action, IP, metadata (includes commands sent through the exec API) | PostgreSQL | none |
| Webhooks, including signing secrets | PostgreSQL | none |
| Tasks: prompt, agent output, changes to files; until deleted | PostgreSQL | none |
| Login sessions, share and invite links | Redis | expire by TTL |
| Terminal recordings: everything shown on screen | volume `recordings` | none |
| Home directories: source code, CLI credentials, shell history | volumes `termless-home-<id>` | none |
| Requests of user containers | `docker compose logs egress` | Docker log rotation |

Recordings and home volumes may contain secrets in clear text. Encrypt the host disk if that
matters.

## How long

Nothing expires by default except Redis entries. Set in `.env`:

| Variable | Effect |
| --- | --- |
| `RECORDING_RETENTION_DAYS` | recordings older than this are deleted, files included |
| `AUDIT_RETENTION_DAYS` | audit entries older than this are deleted |
| `RECORDING_MAX_MB` | size limit of one recording (default 50) |

The rules run at API start and once a day.

## Erasing a user

Admin panel → Delete, or `DELETE /api/v1/admin/users/{id}`. In this order: API tokens and logins
are revoked; the container, home volume and network are removed; recording files are deleted; the
account row is deleted, which cascades to sessions, workspaces, recordings, variables, templates,
snippets, webhooks, preferences and **the user's own audit entries**. If a step fails the account
remains and the request can be repeated. One audit entry by the administrator records the erased id.

Not covered by erasure:

- backups made earlier (`backups/`): rotate them and state the period in your privacy notice;
- container logs of the proxy and API, until Docker rotates them;
- data already sent to third parties (AI providers, git hosting, webhook receivers).

## Decisions left to the operator

The defaults keep everything. Before holding data of outsiders, decide the retention periods,
whether audit entries must outlive an erased account (a legal-obligation question; the current
behaviour erases them), the backup rotation, and publish a privacy notice.

## Backups

`make backup` writes the database, recordings and home volumes to `backups/<timestamp>/`.
`.env` is not included: without its `ENCRYPTION_KEY` the stored variables and TOTP secrets cannot
be read. Restore with `make restore BACKUP=backups/<timestamp>`.
