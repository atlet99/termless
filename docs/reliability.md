# Reliability

What survives which failure on a single host, and how to get the rest back.

## Failures

| Failure | Terminals | Data | Action |
| --- | --- | --- | --- |
| Browser or network drops | keep running | kept | reconnects itself; idle ones live 24 hours |
| Deployment | keep running | kept | the runner reconnects the egress proxy within 10 seconds |
| Docker restart or upgrade | keep running (`live-restore`) | kept | none |
| User container or server crash, reboot | recreated on the next visit | kept | see below |
| Out of memory | terminals are sacrificed first (`oom-score-adj`) | kept | none |
| Server or disk lost | lost | back to the last copy outside the server | restore on a new host |

## What a recreated terminal brings back

Processes cannot survive a reboot. The runner restores what can be restored:

- `bash`: the last 2000 lines of the screen, saved every minute into
  `~/.termless/scrollback`, and the command history, written after every command.
- Claude Code: each tab has its own conversation id (`--session-id`), resumed with `--resume`.
- opencode: starts anew; `opencode --continue` or its session list reaches earlier work.
- Tools you installed, projects and settings live in `$HOME` and are always there.

The saved screen may contain secrets printed in the terminal. It stays in the owner's home volume
(mode 600), is part of backups and is removed when the terminal is closed.

## Backups

`hack/backup.sh` saves the database, recordings and home volumes (without `~/.npm`, `~/.cache` and
chosen tool releases). A backup appears under its final name only when complete.

| When | Name | Kept |
| --- | --- | --- |
| daily at 03:30, or after boot if missed | `auto-daily-*` | 3 |
| before a deployment changes the services | `auto-deploy-*` | 2 |
| `make server-backup` from your machine | `backups/server/*.tar` locally | all |

Backups on the server do not survive the loss of the server: run `make server-backup` regularly.
`.env` is not part of a backup; without its `ENCRYPTION_KEY` stored variables cannot be read.

## A new server

1. Point `REMOTE_*` in `.env` to it and run `make deploy`.
2. Unpack a downloaded copy into `/opt/termless/backups/` on the server.
3. In `/opt/termless` run `sh hack/backup.sh restore backups/<directory>`.

## Not covered

One host means downtime while it is down. There is no external monitoring: point an uptime service
at `https://<domain>/ready`.

## Watching from another machine

`make watch-install` (macOS) adds an agent that every 15 minutes asks the server whether it is
ready, shows a notification when it stops answering and when it returns, and downloads a backup when
the newest copy in `backups/server/` is a day old; seven copies are kept. It runs only while the Mac
is awake and uses the same `.env` and Keychain item as deployment; macOS may ask once to allow
access to that item. `make watch` runs one round, `make watch-remove` removes the agent. The log is
`backups/watch.log`.

