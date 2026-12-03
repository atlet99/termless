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

# Hard disk quota for every user's home volume, using XFS directory-tree (project) quotas.
# Run as root on a Linux Docker host whose data root is on XFS mounted with prjquota; repeat
# (cron, systemd timer) so that new volumes are covered. DRY_RUN=1 only prints the commands.
set -eu

limit="${DISK_QUOTA_MB:-1024}m"
projects="${PROJECTS_FILE:-/etc/termless.projects}"
projid="${PROJID_FILE:-/etc/termless.projid}"

run() {
  if [ "${DRY_RUN:-0}" = "1" ]; then
    echo "$@"
  else
    "$@"
  fi
}

root=$(docker info --format '{{.DockerRootDir}}')
if [ "${DRY_RUN:-0}" != "1" ]; then
  [ "$(id -u)" = "0" ] || { echo "run as root" >&2; exit 1; }
  mount=$(findmnt -no TARGET --target "$root")
  findmnt -no OPTIONS --target "$root" | grep -qE 'prjquota|pquota' ||
    { echo "$mount is not XFS mounted with prjquota" >&2; exit 1; }
else
  mount=$root
  projects=/dev/null
  projid=/dev/null
fi

: >"$projects"
: >"$projid"
for volume in $(docker volume ls -q --filter name=termless-home-); do
  path=$(docker volume inspect --format '{{.Mountpoint}}' "$volume")
  # A stable numeric project id derived from the volume name
  id=$(printf '%s' "$volume" | cksum | awk '{ print ($1 % 2000000000) + 1000 }')
  echo "$id:$path" >>"$projects"
  echo "$volume:$id" >>"$projid"
  run xfs_quota -x -D "$projects" -P "$projid" -c "project -s $volume" "$mount"
  run xfs_quota -x -D "$projects" -P "$projid" -c "limit -p bhard=$limit $volume" "$mount"
done
