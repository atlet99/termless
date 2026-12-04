# Deployment with Ansible

`runners/` deploys Termless to one Ubuntu or Debian server from your machine; nothing is built on
the server, and neither its address nor its credentials leave your machine.

`make ship` builds the images of the current commit here (`linux/amd64`), keeps them in a registry
container on `127.0.0.1:5055`, opens an SSH tunnel to it and runs the role. The server downloads only
the layers it does not have yet; the first deployment this way sends everything. `make ship-images`
only builds. GitHub is not involved. `make deploy` without the tunnel instead pulls what the **Images**
workflow published to `ghcr.io/atlet99/termless`.

## Everyday commands

| Command | Effect |
| --- | --- |
| `make local-up` / `local-down` / `local-reset` | A stack on `http://localhost:8080` with its own `.env.local` |
| `make local-password` | Local administrator password to the clipboard |
| `make images-clean` | Remove this project's replaced and shipped images |
| `make e2e` | Headless browser checks on a throwaway stack; closes and removes everything, also when interrupted |
| `make ship` | Build the commit here, send it over SSH, deploy |
| `make admin-password` | Server administrator password to the clipboard |

The local stack and the browser checks build the same `termless-dev/*` images, and `local-up`, `e2e`
and `ship` clean up after themselves, so one set of images stays. The registry of `ship` is removed
with its content after a successful deployment. The build cache is Docker's, shared with other
projects, and is left to Docker (`docker builder prune` empties it for all of them).

Local image builds share one package cache, so a package is downloaded once. CI keeps a layer cache
in the registry. The tools in the terminal image (Claude Code, opencode) are therefore updated only
when `workspace.Dockerfile` changes.

## Prerequisites

- Control machine: macOS (credentials are read from the Keychain), Python 3.13 or newer, `make`.
- Server: SSH access for a user with `sudo`, a DNS name pointing at it, port 443 free.
- A generic password item in the Keychain: its account is the SSH user, its password the
  SSH and `sudo` password.
- Docker with buildx on the control machine. SSH of the server allows TCP forwarding.

## Settings

All of them come from `.env` in the repository root, which is not committed. Only `REMOTE_` keys are
read; the file is parsed, never executed.

| Key | Required | Meaning |
| --- | --- | --- |
| `REMOTE_HOST`, `REMOTE_PORT` | yes | SSH address |
| `REMOTE_KEYCHAIN_ITEM` | yes | Keychain item with the SSH credentials |
| `REMOTE_DOMAIN` | yes | Public name; Caddy obtains its certificate over port 443 |
| `REMOTE_GVISOR` | no | `true` runs user terminals under gVisor |
| `REMOTE_IMAGE_TAG` | no | Commit to deploy; default is the local `HEAD` |
| `REMOTE_REGISTRY_KEYCHAIN_ITEM` | no | Item with a `read:packages` token, for private images |
| `REMOTE_APP_<NAME>` | no | Becomes `<NAME>` in the server's `.env` |

Values are taken literally: no quotes and no trailing comments.

## Commands

```bash
make deploy-setup    # runners/.venv from requirements.txt, roles from requirements.yml
make deploy-lint
make deploy-check    # dry run: connects, changes nothing
make deploy
make deploy ARGS='--tags app,verify'
```

A dry run on a fresh server stops where a later step needs something an earlier one would install.

## What the role does

| Tag | Effect |
| --- | --- |
| `firewall` | SSH rate limited, HTTPS allowed, other incoming denied, Docker-published ports closed unless routed. Existing rules are not removed |
| `swap` | 2 GB swap file on hosts under 3 GB of memory |
| `docker` | Docker CE through [geerlingguy.docker](https://github.com/geerlingguy/ansible-role-docker). It removes the distribution's `docker.io`; `/var/lib/docker` and the existing daemon settings are kept; log rotation is added. The daemon restarts |
| `app` | Copies compose files to `/opt/termless`, creates secrets once, pulls and starts the services, removes unused images of earlier releases ([community.docker](https://docs.ansible.com/projects/ansible/latest/collections/community/docker/index.html)) |
| `verify` | Waits for `https://<domain>/ready` and runs the isolation checks |

## First login

The administrator is `INITIAL_ADMIN_EMAIL` (default `admin@example.com`) with
`INITIAL_ADMIN_PASSWORD` from the server's `.env`:

```bash
echo 'grep ^INITIAL_ADMIN /opt/termless/.env' | sh hack/remote.sh root
```

The password from the environment is a default: after the first login the
dashboard asks for a new one, and until then the API and terminals refuse the account. The same
holds for users an administrator creates.

`make admin-hash` prepares the default for a server: it receives only the argon2id hash
(`REMOTE_APP_INITIAL_ADMIN_PASSWORD_HASH`) and drops any plain password from its `.env`. Images
never contain `.env` files.

`REMOTE_APP_INITIAL_ADMIN_SYNC_PASSWORD=true` makes the environment own the password instead: it is
re-applied on every start, which also recovers a forgotten one. Set it back to `false` afterwards.

Without the sync key `INITIAL_ADMIN_*` only take effect before the first start.

## Two-factor authentication

Every user decides: Settings → Two-factor authentication shows a QR code for any TOTP app (Google
Authenticator and others, no account or fee needed) and eight one-time backup codes. An
administrator can switch it off for someone else (Admin → Reset 2FA). If the only administrator
loses both the app and the codes, on the server:

```bash
docker compose exec postgres psql -U termless -d termless -c \
  'UPDATE "User" SET "twoFactorEnabled" = false WHERE email = '\''admin@example.com'\''' -c \
  'DELETE FROM "TwoFactor" WHERE "userId" IN (SELECT id FROM "User" WHERE NOT "twoFactorEnabled")'
```

## Operating

Failures, recovery and backups: `reliability.md`.

On the server, in `/opt/termless`, plain `docker compose ps|logs` and `make backup` work.
`.env` holds `ENCRYPTION_KEY`: keep a copy elsewhere, backups do not contain it.

The images of this public repository can be pulled anonymously. For private packages set
`REMOTE_REGISTRY_KEYCHAIN_ITEM`.

gVisor is enabled with `REMOTE_GVISOR=true`. User namespace remapping is not part of the role yet: see
[isolation.md](isolation.md).
