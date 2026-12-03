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

# Backup and restore of the database, recordings and users' home volumes.

# Acceptance checks of the isolation of user containers, run against a started compose stack.
# Creates two throwaway users in the runner, checks them and erases them again.
set -u

a="verifya$$"
b="verifyb$$"
failures=0

# Calls the runner from inside the API container, which holds the token
runner() {
  docker compose exec -T api node -e '
    const [method, path, body] = process.argv.slice(1)
    fetch("http://runner:3001" + path, {
      method,
      headers: { authorization: "Bearer " + process.env.RUNNER_TOKEN, ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body } : {}),
    }).then(async (r) => { if (!r.ok) { console.error(r.status, await r.text()); process.exit(1) } })
  ' "$@"
}

inside() {
  user=$1
  shift
  docker exec "termless-user-$user" bash -lc "$*" 2>/dev/null
}

check() {
  title=$1
  shift
  if "$@" >/dev/null 2>&1; then
    echo "ok    $title"
  else
    echo "FAIL  $title"
    failures=$((failures + 1))
  fi
}

refuses() { ! "$@"; }
reaches() { inside "$1" "curl -fs -m 8 -o /dev/null $2"; }
resolves() { inside "$1" "getent hosts $2"; }
status_of() { inside "$1" "awk '\$1 == \"$2:\" { print \$2 }' /proc/self/status"; }
equals() { [ "$1" = "$2" ]; }

cleanup() {
  runner DELETE "/users/$a/data" >/dev/null 2>&1
  runner DELETE "/users/$b/data" >/dev/null 2>&1
}
trap cleanup EXIT

runner PUT "/users/$a/sessions/s" '{"tool":"BASH","profile":"base"}' || exit 1
runner PUT "/users/$b/sessions/s" '{"tool":"BASH","profile":"packages"}' || exit 1

runtime=$(docker inspect --format '{{.HostConfig.Runtime}}' "termless-user-$a")
mapping=$(inside "$a" "awk 'NR==1 {print \$2}' /proc/self/uid_map")
echo "runtime: $runtime"
if [ "$mapping" = "0" ]; then
  echo "user namespace remapping: OFF (root in a sudo container is uid 0 of the host)"
else
  echo "user namespace remapping: container uid 0 is host uid $mapping"
fi

echo "--- base profile"
check "runs as an unprivileged user" refuses equals "$(inside "$a" id -u)" 0
check "has no capabilities" equals "$(status_of "$a" CapEff)" 0000000000000000
check "cannot use sudo" refuses inside "$a" "sudo -n true"
check "is limited in processes" refuses equals "$(docker inspect --format '{{.HostConfig.PidsLimit}}' "termless-user-$a")" 0
check "has no Docker socket" refuses inside "$a" "test -e /var/run/docker.sock"

echo "--- network"
policy=$(docker compose exec -T egress printenv EGRESS_POLICY)
echo "egress policy: $policy"
check "reaches the package registry" reaches "$a" https://registry.npmjs.org/
if [ "$policy" = allowlist ]; then
  check "is refused other domains" refuses reaches "$a" https://example.com/
else
  check "reaches any public site" reaches "$a" https://example.com/
fi
check "is refused private addresses through the proxy" refuses reaches "$a" http://10.0.0.1/
check "is refused the server's loopback through the proxy" refuses reaches "$a" http://127.0.0.2/
check "has no direct route out" refuses reaches "$a" "--noproxy '*' https://1.1.1.1/"
check "cannot reach cloud metadata" refuses reaches "$a" http://169.254.169.254/
for service in postgres redis api runner "termless-user-$b"; do
  check "cannot resolve $service" refuses resolves "$a" "$service"
done

echo "--- packages profile"
check "has root through sudo" equals "$(inside "$b" "sudo -n id -u")" 0
check "installs a system package" inside "$b" "sudo apt-get update -qq && sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3-venv"
check "cannot mount filesystems" refuses inside "$b" "sudo mount -t tmpfs none /mnt"
check "root has no direct route out" refuses inside "$b" "sudo curl --noproxy '*' -fs -m 8 https://1.1.1.1/"

echo "--- revocation"
inside "$b" "echo keep > ~/keep"
runner DELETE "/users/$b/container"
runner PUT "/users/$b/sessions/s" '{"tool":"BASH","profile":"base"}'
check "loses sudo" refuses inside "$b" "sudo -n true"
check "keeps the home directory" inside "$b" "grep -q keep ~/keep"

echo
if [ "$failures" -gt 0 ]; then
  echo "$failures check(s) failed"
  exit 1
fi
echo "all checks passed"
