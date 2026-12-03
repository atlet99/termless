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

# Runs the database tests of the API against a throwaway PostgreSQL
set -eu

name="termless-test-db-$$"
port=${TEST_DB_PORT:-55432}
trap 'docker rm --force "$name" >/dev/null 2>&1' EXIT
docker run --detach --name "$name" -e POSTGRES_PASSWORD=test -p "127.0.0.1:$port:5432" \
  postgres:17-alpine >/dev/null
until docker exec "$name" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do sleep 1; done
url="postgresql://postgres:test@127.0.0.1:$port/postgres"
DATABASE_URL=$url pnpm exec prisma migrate deploy >/dev/null
TEST_DATABASE_URL=$url pnpm --filter @termless/api exec vitest run db.test
