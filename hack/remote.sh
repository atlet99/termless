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

# Runs commands on a test server. Address comes from .env, credentials from the macOS Keychain.
set -eu
umask 077

usage() {
  echo "usage: sh $0 run <command> | root < script.sh | tunnel <port> <local command>" >&2
  exit 2
}

env_file=${ENV_FILE:-$(dirname "$0")/../.env}

# Reads one key without sourcing .env, so nothing in that file is executed
setting() {
  found=$(sed -n "s/^$1=//p" "$env_file" | tail -n 1)
  [ -n "$found" ] || { echo "$1 is not set in $env_file" >&2; exit 1; }
  printf '%s' "$found"
}

host=$(setting REMOTE_HOST)
port=$(setting REMOTE_PORT)
item=$(setting REMOTE_KEYCHAIN_ITEM)
user=$(security find-generic-password -s "$item" | sed -n 's/^ *"acct"<blob>="\(.*\)"$/\1/p')
[ -n "$user" ] || { echo "Keychain item $item has no account name" >&2; exit 1; }

# ssh asks this helper for the password: it never appears in arguments, files or output
askpass=$(mktemp)
trap 'rm -f "$askpass"' EXIT
printf '#!/bin/sh\nexec security find-generic-password -s "$TERMLESS_KEYCHAIN_ITEM" -w\n' >"$askpass"
chmod 700 "$askpass"

control=termless persist=120
remote() {
  TERMLESS_KEYCHAIN_ITEM=$item SSH_ASKPASS=$askpass SSH_ASKPASS_REQUIRE=force \
    ssh -o StrictHostKeyChecking=accept-new -o NumberOfPasswordPrompts=1 \
    -o ConnectTimeout=15 -o ServerAliveInterval=30 \
    -o ControlMaster=auto -o "ControlPath=$HOME/.ssh/$control-%C" -o "ControlPersist=$persist" \
    -l "$user" -p "$port" "$host" "$@"
}

case ${1:-} in
  run)
    [ $# -ge 2 ] || usage
    shift
    remote "$@"
    ;;
  root)
    # With passwordless sudo the password must not be sent: the shell would read it as a command
    if remote 'sudo -k -n true' </dev/null 2>/dev/null; then
      remote 'sudo -n sh -s'
    else
      { security find-generic-password -s "$item" -w; cat; } | remote "sudo -k -S -p '' sh -s"
    fi
    ;;
  tunnel)
    # While the command runs here, the server's 127.0.0.1:<port> reaches the same port of this machine
    [ $# -ge 3 ] || usage
    forward=127.0.0.1:$2:127.0.0.1:$2
    shift 2
    # No idle limit: a forwarding alone does not count as use, and a backup may come before the pull
    control=tl-tun persist=yes
    remote -O exit 2>/dev/null || true
    remote -f -N -o ExitOnForwardFailure=yes -R "$forward"
    trap 'remote -O exit 2>/dev/null || true; rm -f "$askpass"' EXIT
    trap 'exit 130' INT TERM
    "$@"
    ;;
  *) usage ;;
esac
