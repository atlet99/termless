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

# Stops or erases a local compose project together with the user terminals its runner started.
# Compose settings (project, files, env file) come from the environment: see makefiles/local.mk
set -eu

project=${COMPOSE_PROJECT_NAME:?}
prefix="${project}_workspaces-"
networks=$(docker network ls --format '{{.Name}}' | grep "^$prefix" || true)

case ${1:-} in
  stop)
    for network in $networks; do
      docker stop "termless-user-${network#"$prefix"}" >/dev/null 2>&1 || true
    done
    docker compose stop
    ;;
  erase)
    for network in $networks; do
      docker rm --force "termless-user-${network#"$prefix"}" >/dev/null 2>&1 || true
    done
    docker compose down --volumes --remove-orphans
    for network in $networks; do
      docker volume rm --force "termless-home-${network#"$prefix"}" >/dev/null
      docker network rm "$network" >/dev/null 2>&1 || true
    done
    ;;
  *)
    echo "usage: sh $0 stop | erase" >&2
    exit 2
    ;;
esac
