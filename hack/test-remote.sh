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

# Checks hack/remote.sh against stand-ins for ssh and the Keychain: no server is contacted
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

printf 'REMOTE_HOST=server.invalid\nREMOTE_PORT=22\nREMOTE_KEYCHAIN_ITEM=item\n' >"$work/env"
printf '#!/bin/sh\necho %s\n' "'    \"acct\"<blob>=\"tester\"'" >"$work/security"
printf '#!/bin/sh\necho "$*" >>"%s/ssh.log"\n' "$work" >"$work/ssh"
chmod 700 "$work/security" "$work/ssh"

remote() {
  PATH="$work:$PATH" ENV_FILE="$work/env" sh "$root/hack/remote.sh" "$@"
}

fail() {
  echo "remote.sh: $1" >&2
  exit 1
}

remote run true || fail "run failed"
grep -q 'ControlPersist=120 .* true$' "$work/ssh.log" || fail "run did not reach ssh"

: >"$work/ssh.log"
out=$(remote tunnel 5055 echo ran) || fail "tunnel failed"
[ "$out" = ran ] || fail "tunnel did not run the command"
grep -q 'ControlPersist=yes .* -f -N .* -R 127.0.0.1:5055:127.0.0.1:5055$' "$work/ssh.log" ||
  fail "the forwarding must stay open without an idle limit"
tail -n 1 "$work/ssh.log" | grep -q ' -O exit$' || fail "the tunnel was left open"

if remote tunnel 5055 false; then fail "a failing command must fail the tunnel"; fi

echo "remote.sh ok"
