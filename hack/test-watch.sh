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

set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/bin" "$work/copies"
printf '#!/bin/sh\ncat "%s/answer"\n' "$work" >"$work/bin/curl"
printf '#!/bin/sh\necho "$1" >>"%s/said"\n' "$work" >"$work/bin/say"
printf '#!/bin/sh\n: >"%s/copies/20990101-000000.tar"\n' "$work" >"$work/bin/backup"
chmod +x "$work"/bin/*
watch() {
  PATH="$work/bin:$PATH" WATCH_DOMAIN=example.invalid WATCH_COPIES="$work/copies" WATCH_KEEP=2 \
    WATCH_RETRY_SECONDS=0 WATCH_NOTIFY="$work/bin/say" WATCH_BACKUP="$work/bin/backup" \
    sh hack/watch.sh >/dev/null
}
: >"$work/said"

echo '{"status":"down"}' >"$work/answer"
! watch
! watch
[ "$(grep -c 'does not answer' "$work/said")" = 1 ]

echo '{"status":"ok"}' >"$work/answer"
for day in 01 02 03; do : >"$work/copies/202001$day-000000.tar"; touch -t 202001010000 "$work/copies/202001$day-000000.tar"; done
watch
grep -q 'answers again' "$work/said"
[ "$(ls "$work/copies")" = "$(printf '20200103-000000.tar\n20990101-000000.tar')" ]
WATCH_AGENTS="$work/agents" WATCH_LAUNCHCTL=true sh hack/watch.sh install >/dev/null
grep -q "<string>$(pwd)/hack/watch.sh</string>" "$work/agents/com.termless.watch.plist"
if command -v plutil >/dev/null; then plutil -lint "$work/agents/com.termless.watch.plist" >/dev/null; fi
WATCH_AGENTS="$work/agents" WATCH_LAUNCHCTL=true sh hack/watch.sh remove >/dev/null
[ ! -e "$work/agents/com.termless.watch.plist" ]
echo "watch.sh: ok"
