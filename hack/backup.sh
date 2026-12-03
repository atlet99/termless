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
# .env is not included: keep its ENCRYPTION_KEY elsewhere, or stored env vars are unreadable.
set -eu
umask 077

usage() {
  echo "usage: sh $0 backup | restore <directory>" >&2
  exit 2
}

# Runs tar in a throwaway container that sees only the given volume
volume_tar() {
  volume=$1
  mode=$2
  shift 2
  docker run --rm -i --network none -v "$volume:/data:$mode" alpine:3.22 "$@"
}

# Removes the oldest backups of one prefix; backups made by hand are never touched
prune() {
  [ -n "${BACKUP_KEEP:-}" ] || return 0
  find backups -mindepth 1 -maxdepth 1 -type d -name "${BACKUP_PREFIX:?}*" | sort -r |
    tail -n "+$((BACKUP_KEEP + 1))" | while read -r old; do rm -rf "$old"; done
}

# A directory under its final name is complete: it is written elsewhere and renamed
backup() {
  stamp=$(date +%Y%m%d-%H%M%S)
  directory="backups/${BACKUP_PREFIX:-}$stamp"
  partial="backups/.partial-$stamp"
  mkdir -p "$partial/homes"
  find backups -mindepth 1 -maxdepth 1 -name '.partial-*' -mtime +0 -exec rm -rf {} +
  docker compose exec -T postgres pg_dump -U termless -Fc termless >"$partial/postgres.dump"
  docker compose exec -T postgres pg_restore --list <"$partial/postgres.dump" >/dev/null
  docker compose exec -T api tar -C /data -czf - . >"$partial/recordings.tar.gz"
  for volume in $(docker volume ls -q --filter name=termless-home-); do
    # Caches and chosen tool releases can be downloaded again
    volume_tar "$volume" ro tar -C /data --exclude=./.npm --exclude=./.cache \
      --exclude=./.termless/tools --exclude='*.partial' -czf - . >"$partial/homes/$volume.tar.gz"
  done
  mv "$partial" "$directory"
  prune
  echo "Backup saved to $directory"
}

restore() {
  directory=$1
  [ -f "$directory/postgres.dump" ] || usage
  echo "This REPLACES the database, recordings and home volumes with $directory."
  printf "Type 'yes' to confirm: "
  read -r confirm
  [ "$confirm" = "yes" ] || exit 1

  docker compose stop api runner
  docker ps -aq --filter label=termless.user | xargs -r docker rm --force >/dev/null
  docker compose up -d --wait postgres
  docker compose exec -T postgres \
    pg_restore -U termless -d termless --clean --if-exists --single-transaction \
    <"$directory/postgres.dump"
  docker compose run --rm --no-deps -T --entrypoint sh api \
    -c 'find /data -mindepth 1 -type f -delete && tar -C /data -xzf -' \
    <"$directory/recordings.tar.gz"
  for archive in "$directory"/homes/*.tar.gz; do
    [ -f "$archive" ] || continue
    volume=$(basename "$archive" .tar.gz)
    volume_tar "$volume" rw sh -c 'find /data -mindepth 1 -delete && tar -C /data -xzf -' <"$archive"
  done
  docker compose up -d --wait
  echo "Restored from $directory"
}

case "${1:-}" in
  backup) backup ;;
  restore)
    [ $# -eq 2 ] || usage
    restore "$2"
    ;;
  *) usage ;;
esac
