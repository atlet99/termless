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

import { getRedisClient } from '@termless/auth'
import crypto from 'node:crypto'

import type { WebSocket } from 'ws'

export type LinkKind = 'share' | 'invite'

// eslint-disable-next-line @typescript-eslint/naming-convention -- values of the expiresIn field
export const LINK_TTL_SECONDS = { '1h': 3600, '24h': 86_400, '7d': 604_800 } as const
const RECHECK_MS = 5000

export const linkKey = (kind: LinkKind, token: string) => `termless:${kind}:${token}`
const indexKey = (sessionId: string) => `termless:session-links:${sessionId}`

export async function createLink(
  redisUrl: string,
  kind: LinkKind,
  data: { sessionId: string } & Record<string, unknown>,
  ttlSeconds: number,
): Promise<string> {
  const client = await getRedisClient(redisUrl)
  const token = crypto.randomBytes(32).toString('hex')
  const key = linkKey(kind, token)
  await client.set(key, JSON.stringify({ ...data, createdAt: Date.now() }), {
    expiration: { type: 'EX', value: ttlSeconds },
  })
  await client.sAdd(indexKey(data.sessionId), key)
  await client.expire(indexKey(data.sessionId), LINK_TTL_SECONDS['7d'])
  return token
}

/** Revokes every view and invite link of a session. */
export async function revokeLinks(redisUrl: string, sessionId: string): Promise<void> {
  const client = await getRedisClient(redisUrl)
  const keys = await client.sMembers(indexKey(sessionId))
  for (const key of keys) await client.del(key)
  await client.del(indexKey(sessionId))
}

/** Disconnects a guest soon after their link is revoked or expires. */
export function closeWhenRevoked(socket: WebSocket, redisUrl: string, key: string): void {
  const recheck = async () => {
    try {
      const client = await getRedisClient(redisUrl)
      if ((await client.get(key)) === null) socket.close(4003, 'Access revoked')
    } catch {
      // fail closed: access cannot be confirmed
      socket.close(1011, 'Internal error')
    }
  }
  const timer = setInterval(() => void recheck(), RECHECK_MS)
  socket.on('close', () => {
    clearInterval(timer)
  })
}
