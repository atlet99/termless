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

# Tools Debian does not carry (or carries years old), pinned to a release and its checksum.
# To update one: change the version and take both digests from the release page.
set -eu
case "$(dpkg --print-architecture)" in
  amd64) arch=x86_64 go=amd64 ;;
  arm64) arch=aarch64 go=arm64 ;;
  *) echo "unsupported architecture" >&2; exit 1 ;;
esac
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# fetch <url> <sha256 for amd64> <sha256 for arm64>
fetch() {
  sum=$2
  [ "$go" = arm64 ] && sum=$3
  curl -fsSL --retry 5 -o "$work/download" "$1"
  echo "$sum  $work/download" | sha256sum -c - >/dev/null
}

# unpack <name of the binary>: out of the downloaded archive into the path
unpack() {
  rm -rf "$work/files" && mkdir "$work/files"
  tar -xzf "$work/download" -C "$work/files"
  install -m 0755 "$(find "$work/files" -type f -name "$1" | head -n 1)" "/usr/local/bin/$1"
}

dust=1.2.8
fetch "https://github.com/bootandy/dust/releases/download/v$dust/dust-v$dust-$arch-unknown-linux-musl.tar.gz" \
  4480bb9a3936f23cd9a1d5681618821f7f431ae47af0794be99f2baa5a88a60f \
  02140655d64a490e1b1486ae4b55ff797c2e69666e1993cc3c42a2885e169d3c
unpack dust

eza=0.23.5
fetch "https://github.com/eza-community/eza/releases/download/v$eza/eza_$arch-unknown-linux-gnu.tar.gz" \
  35c70c5c43c29108075e58b893234c67ef585f0b53a7eaf8e9e7d4eec9f339b4 \
  40b87ae8628aa2ff0f0d2dc24ab52f689631366385c3da630bae745671fd71ec
unpack eza

delta=0.23.0
fetch "https://github.com/dandavison/delta/releases/download/$delta/delta-$delta-$arch-unknown-linux-gnu.tar.gz" \
  eca9c305f0164bc51413f68aa0722c5bf9d879881fe006a65464ff4325519f26 \
  372f3247b8a53201f254a914afebf168e56428d2bb4a2066c6cdf917c6a2ba21
unpack delta

uv=0.13.12
fetch "https://github.com/astral-sh/uv/releases/download/$uv/uv-$arch-unknown-linux-musl.tar.gz" \
  0161ae6528adaf5e9d4520bdbe8d55f88de35a3ee6e1ec2db6da9b0358e859f1 \
  a7045ebd5c321a7682c7e4c0eb7e091ac5ce3596967323c5e408962197f34bfd
unpack uv
unpack uvx

gh=2.106.0
fetch "https://github.com/cli/cli/releases/download/v$gh/gh_${gh}_linux_$go.tar.gz" \
  a476449fa9625413c54a3734eded62e9e480e49f421ff08e7f3b3879c059a033 \
  5e8a0c51e1a8345f36bd0b8bb88604b6a5388df16f3ab3e3b9b6d794fa223a67
unpack gh

yq=4.54.3
fetch "https://github.com/mikefarah/yq/releases/download/v$yq/yq_linux_$go" \
  129534601871538efe0ba4c5e62a34fb1d5f469bcb975c4fddeb467d82974973 \
  89f69310b61b68d1245065a1241d1fc843f7a36cd6103ffd77ad987613bd1b67
install -m 0755 "$work/download" /usr/local/bin/yq

# A binary built against a newer C library fails here, not in a terminal
for tool in dust eza delta uv uvx gh yq; do "$tool" --version >/dev/null; done
