# Testing on a remote Linux server

## Access

`hack/remote.sh` (run from macOS) connects over SSH. The address is read from `.env`, the account
name and password from a generic password item in the Keychain. Neither is committed, and the
password never appears in arguments, files or output.

```bash
# .env
REMOTE_HOST=server.example.com
REMOTE_PORT=22
REMOTE_KEYCHAIN_ITEM=my-server   # item service name; its account is the SSH user
```

```bash
sh hack/remote.sh run 'uname -a'
echo 'id' | sh hack/remote.sh root     # the script is read from stdin and run with sudo
```

One connection is reused for two minutes, which keeps within `ufw limit` on the SSH port. An
unknown host key is accepted and pinned on first use; a changed key is refused.

## Firewall

Check what is already open before deploying: `ufw status verbose`, `ss -tlnp`.

Docker publishes ports around ufw's input rules. Either install the
[ufw-docker](https://github.com/chaifeng/ufw-docker) block in `/etc/ufw/after.rules`, which closes
published ports until a route rule allows them, or publish on `127.0.0.1` only. With the block in
place, HTTPS only needs:

```bash
ufw allow 443/tcp                              # IPv6 arrives on the host (docker-proxy)
ufw route allow in on eth0 proto tcp from any to any port 443   # IPv4 is forwarded by Docker
```

Keep `in on eth0` (the public interface): an unrestricted route rule is evaluated before Docker's
own isolation rules.

## Deploying

```bash
git archive HEAD | sh hack/remote.sh run 'mkdir -p ~/termless && tar -x -C ~/termless'
```

On the server, in `~/termless`:

```bash
sudo make env      # random secrets; then add SITE_ADDRESS=<domain> and API_PUBLIC_URL=https://<domain>
sudo docker compose -f docker-compose.yml -f docker-compose.public.yml up -d --build
```

The first administrator is `INITIAL_ADMIN_EMAIL` with `INITIAL_ADMIN_PASSWORD` from the server's
`.env`. There is no self-registration.

Small hosts (under 4 GB of memory) need swap for the image builds, `WORKSPACE_MEMORY` below the
physical memory, and are faster when services are built one at a time.
