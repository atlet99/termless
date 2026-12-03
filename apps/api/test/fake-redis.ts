/**
 * Copyright 2026 Abdurakhman Rakhmankulov
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 * http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

const values = new Map<string, string>()
const sets = new Map<string, Set<string>>()

/* eslint-disable @typescript-eslint/require-await, @typescript-eslint/explicit-function-return-type, @typescript-eslint/no-empty-function -- test double */
/** The few node-redis commands the API uses; TTLs are ignored. */
export function createClient() {
  return {
    on: () => {},
    connect: async () => {},
    ping: async () => 'PONG',
    get: async (key: string) => values.get(key) ?? null,
    set: async (key: string, value: string, options?: { condition?: string }) => {
      if (options?.condition === 'NX' && values.has(key)) return null
      values.set(key, value)
      return 'OK'
    },
    del: async (key: string) => {
      values.delete(key)
      sets.delete(key)
    },
    expire: async () => 1,
    sAdd: async (key: string, member: string) => {
      sets.set(key, (sets.get(key) ?? new Set()).add(member))
    },
    sMembers: async (key: string) => [...(sets.get(key) ?? [])],
  }
}

export type RedisClientType = ReturnType<typeof createClient>
