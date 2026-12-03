# Isolation of user containers

## Model

```text
browser ── caddy ── api ── runner ── container termless-user-<id>
                                       │ private network, no route out
                                       └── egress proxy ── allowed domains
```

- Only the `runner` holds the Docker socket, which equals root on the host. The API reaches it over
  a private network with `RUNNER_TOKEN`; the runner accepts no image, mount or capability input.
- Every user has a container, a home volume (`termless-home-<id>`) and a network of their own.
- Limits per container: memory, CPU, process count (`WORKSPACE_MEMORY`, `WORKSPACE_CPUS`,
  `WORKSPACE_PIDS`).

| Profile | Roles | Privileges |
| --- | --- | --- |
| `base` | VIEWER, DEVELOPER | non-root, all capabilities dropped, `no-new-privileges` |
| `packages` | OPERATOR, ADMIN | non-root with `sudo`; only the capabilities `apt`/`dpkg` need |

Changing a role replaces the container at once. `$HOME` survives; installed packages do not.
`~/.termless/setup.sh`, if executable, runs when a container is created.

## Egress

User networks are created with `--internal` and `gateway_mode_ipv4=isolated` (Docker 28 or newer):
no route to the internet, the host or cloud metadata. The only peer is the squid proxy in
`infra/egress`, which refuses private destination addresses after DNS resolution and logs every
request (`docker compose logs egress`). `EGRESS_POLICY` says what else is reachable:

| Policy | Reachable |
| --- | --- |
| `open` (default) | every public address and port, except mail on port 25 |
| `allowlist` | HTTP and HTTPS to the domains in `allowlist.txt` |

On a server set it with `REMOTE_APP_EGRESS_POLICY` in `.env`. Take `allowlist` when the people
using the terminals are not trusted: under `open`, whatever runs there can send data anywhere.

Programs reach the internet through `HTTP_PROXY`/`HTTPS_PROXY`; one that ignores them has no
network. `ssh` goes through the proxy too (`/etc/ssh/ssh_config.d/termless.conf`), so under `open`
it works with other servers. GitHub addresses in `git@` form are still rewritten to HTTPS, which
lets plugin marketplaces install without a key.

The proxy has a fixed IP and MAC address on every user network. A deployment replaces its
container: the runner reconnects it at startup and every 10 seconds. The fixed MAC matters under
gVisor, which keeps the previous one long enough for the next request to time out.

The proxy takes the last address of each `/28` user network and containers learn it through
`/etc/hosts`. Docker's embedded DNS (`127.0.0.11`) is not used, because
[gVisor cannot reach it](https://gvisor.dev/docs/user_guide/faq/) on user-defined networks.

## Verification

```bash
make verify-isolation
```

Creates two throwaway users, checks the properties above and erases them. It prints the runtime and
whether user namespace remapping is active. It runs in the CI smoke job.

## Hardening a Linux host

Status: the scripts and settings below follow the vendor documentation. The checks pass on `runc`
without remapping; **`runsc` runs on the project's test server; `userns-remap` has not been run yet**. Run
`make verify-isolation` after each step.

### 1. User namespace remapping

Root inside a container becomes an unprivileged host uid
([Docker documentation](https://docs.docker.com/engine/security/userns-remap/)).

1. `make backup`. Enabling remapping hides all existing images, containers **and volumes**: Docker
   starts a separate data directory for the mapping.
2. `/etc/docker/daemon.json`:

   ```json
   { "userns-remap": "default" }
   ```

3. `sudo systemctl restart docker`
4. Start with the override and restore the data:

   ```bash
   docker compose -f docker-compose.yml -f docker-compose.hardened.yml up -d --build
   make restore BACKUP=backups/<directory>
   ```

Known limitations from the Docker documentation: `--network=host` and `--pid=host` are unavailable,
`--privileged` needs `--userns=host`, volume drivers must understand the mapping, and a container
started with `--userns=host` sees image files owned by the remapped uid, which breaks `sudo` inside
it. Only the runner opts out; it uses neither.

### 2. gVisor

gVisor needs Linux on x86_64 or arm64 ([installation](https://gvisor.dev/docs/user_guide/install/)).

```bash
sudo apt-get update && sudo apt-get install -y runsc   # after adding the gVisor repository
sudo runsc install -- --allow-suid                     # registers the runtime; sudo needs the flag
sudo systemctl restart docker
```

Set `WORKSPACE_RUNTIME=runsc` (the hardened override does). Existing containers keep their old
runtime until replaced: remove them with `docker rm -f $(docker ps -aq --filter label=termless.user)`.
Expect some system calls and packages to behave differently; see
[application compatibility](https://gvisor.dev/docs/user_guide/compatibility/).

### 3. Disk quotas

Termless itself checks the home size only when a session starts (`DISK_QUOTA_MB`). Docker's
`--storage-opt size` limits a container's root filesystem, not volumes. A hard limit on volumes
needs filesystem quotas:

1. Put Docker's data root on XFS mounted with `prjquota` (`/etc/fstab`; the root filesystem also
   needs `rootflags=pquota` on the kernel command line).
2. Run as root, periodically so that new volumes are covered:

   ```bash
   DRY_RUN=1 sh hack/xfs-quota.sh                    # shows the commands
   sudo DISK_QUOTA_MB=2048 sh hack/xfs-quota.sh
   ```

The script uses XFS directory-tree quotas
([xfs_quota(8)](https://man7.org/linux/man-pages/man8/xfs_quota.8.html)). Only its dry run has been
executed. Writes beyond the limit fail with "no space left on device".

Setting up such a server is described in [remote-testing.md](remote-testing.md).

## What isolation does not cover

- Without remapping or gVisor, root in a `packages` container is the host's uid 0 restricted by
  capabilities and seccomp. A kernel vulnerability would reach the host.
- Under `open` data can be sent anywhere; even the allowlist is not exfiltration prevention.
- One host: no high availability; containers share the kernel unless gVisor is used.
