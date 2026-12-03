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

import type { RedisClientType } from 'redis'
import { createClient } from 'redis'

let redisClient: Promise<RedisClientType> | null = null

async function connect(redisUrl: string): Promise<RedisClientType> {
  const client: RedisClientType = createClient({ url: redisUrl })
  // Emitted on every failed reconnect; node-redis keeps retrying on its own
  client.on('error', (error: unknown) => {
    console.error('Redis error:', error)
  })
  await client.connect()
  return client
}

/** One client per process, shared by concurrent first callers. */
export function getRedisClient(redisUrl: string): Promise<RedisClientType> {
  redisClient ??= connect(redisUrl).catch((error: unknown) => {
    redisClient = null
    throw error
  })
  return redisClient
}
