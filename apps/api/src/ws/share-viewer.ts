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

import { bridge } from '../lib/bridge.js'
import { attachTerminal, ensureTerminal } from '../lib/runner.js'
import { closeWhenRevoked, linkKey } from '../lib/share-links.js'

import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { WebSocket } from 'ws'

async function handleViewer(
  fastify: FastifyInstance,
  redisUrl: string,
  socket: WebSocket,
  request: FastifyRequest,
) {
  // Viewers may only report their size and acknowledge output; input frames are dropped
  const pipe = bridge(socket, (_data, isBinary) => !isBinary)

  const { shareToken } = request.params as { shareToken: string }
  const client = await getRedisClient(redisUrl)
  const key = linkKey('share', shareToken)
  const data = await client.get(key)
  if (!data) {
    socket.close(4004, 'Share link not found or expired')
    return
  }

  const { sessionId } = JSON.parse(data) as { sessionId: string }
  const session = await fastify.prisma.session.findUnique({ where: { id: sessionId } })
  if (!session) {
    socket.close(4004, 'Session not found')
    return
  }

  closeWhenRevoked(socket, redisUrl, key)
  await ensureTerminal(fastify, session)
  pipe.connect(attachTerminal(session, { readonly: true }))
}

export async function registerShareWs(fastify: FastifyInstance) {
  const redisUrl = process.env.REDIS_URL
  if (!redisUrl) return

  fastify.get('/ws/view/:shareToken', { websocket: true }, (socket: WebSocket, request) => {
    handleViewer(fastify, redisUrl, socket, request).catch((error: unknown) => {
      request.log.error({ error }, 'Share viewer failed')
      socket.close(1011, 'Internal error')
    })
  })
}
