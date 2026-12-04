#!/bin/sh
# Copyright 2026 Abdurakhman Rakhmankulov
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
# http://www.apache.org/licenses/LICENSE-2.0
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

set -u
cd "$(dirname "$0")/.." || exit 1

# watch.sh install | remove: the macOS agent that runs this script every 15 minutes
if [ -n "${1:-}" ]; then
  agents=${WATCH_AGENTS:-$HOME/Library/LaunchAgents}
  launchctl=${WATCH_LAUNCHCTL:-launchctl}
  plist=$agents/com.termless.watch.plist
  "$launchctl" bootout "gui/$(id -u)/com.termless.watch" 2>/dev/null
  case $1 in
    remove) rm -f "$plist" && echo "Watching stopped" ;;
    install)
      mkdir -p "$agents" backups
      here=$(pwd)
      cat >"$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.termless.watch</string>
  <key>ProgramArguments</key><array><string>/bin/sh</string><string>$here/hack/watch.sh</string></array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$PATH</string></dict>
  <key>StartInterval</key><integer>900</integer>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>$here/backups/watch.log</string>
  <key>StandardErrorPath</key><string>$here/backups/watch.log</string>
</dict></plist>
PLIST
      "$launchctl" bootstrap "gui/$(id -u)" "$plist" && echo "Watching every 15 minutes, log: backups/watch.log"
      ;;
    *) echo "usage: watch.sh [install | remove]" >&2; exit 2 ;;
  esac
  exit
fi

COPIES=${WATCH_COPIES:-backups/server}
KEEP=${WATCH_KEEP:-7}
# Hours after which a new copy is taken
EVERY=${WATCH_EVERY_HOURS:-24}
domain=${WATCH_DOMAIN:-$(sed -n 's/^REMOTE_DOMAIN=//p' .env 2>/dev/null)}
state=$COPIES/.down

notify() {
  echo "$(date '+%F %T') $1"
  if [ -n "${WATCH_NOTIFY:-}" ]; then
    "$WATCH_NOTIFY" "$1"
  else
    osascript -e 'on run argv' -e 'display notification (item 1 of argv) with title "Termless"' \
      -e 'end run' "$1" >/dev/null 2>&1
  fi
}

[ -n "$domain" ] || { echo "REMOTE_DOMAIN is not set in .env" >&2; exit 1; }
umask 077
mkdir -p "$COPIES"

# Twice: a single lost request is no outage
healthy() { curl -fsS --max-time 20 "https://$domain/ready" 2>/dev/null | grep -q '"status":"ok"'; }
if healthy || { sleep "${WATCH_RETRY_SECONDS:-30}"; healthy; }; then
  [ -f "$state" ] && notify "The server answers again" && rm -f "$state"
else
  # Said once per outage, not every round
  [ -f "$state" ] || notify "The server does not answer"
  : >"$state"
  exit 1
fi

recent=$(find "$COPIES" -name '*.tar' ! -name '.*' -mmin "-$((EVERY * 60))" | head -n 1)
if [ -z "$recent" ]; then
  if ${WATCH_BACKUP:-make server-backup}; then
    # The newest KEEP copies stay; names begin with the date
    ls -1 "$COPIES" | grep '^[0-9]\{8\}-[0-9]\{6\}\.tar$' | sort -r | tail -n "+$((KEEP + 1))" |
      while read -r old; do rm -f "$COPIES/$old"; done
  else
    notify "The backup of the server failed"
    exit 1
  fi
fi
