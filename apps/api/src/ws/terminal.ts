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
import { hasRole, terminalConnectionsTotal, terminalDuration } from '@termless/shared'
import { StringDecoder } from 'node:string_decoder'

import { bridge } from '../lib/bridge.js'
import { eventBus } from '../lib/event-bus.js'
import { startRecording } from '../lib/recording.js'
import { attachTerminal, ensureTerminal } from '../lib/runner.js'
import { closeWhenRevoked, linkKey } from '../lib/share-links.js'
import { triggerWebhook } from '../routes/webhooks/index.js'

import type { RecordingSession } from '../lib/recording.js'
import type { Role } from '@termless/shared'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { WebSocket } from 'ws'

/** Not even ADMIN joins another user's terminal without the owner's invite. */
async function hasInvite(
  sessionId: string,
  role: Role,
  inviteToken: string | undefined,
): Promise<boolean> {
  const redisUrl = process.env.REDIS_URL
  if (!inviteToken || !redisUrl || !hasRole(role, 'DEVELOPER')) return false

  const client = await getRedisClient(redisUrl)
  const inviteData = await client.get(linkKey('invite', inviteToken))
  if (!inviteData) return false

  const invite = JSON.parse(inviteData) as { sessionId: string }
  return invite.sessionId === sessionId
}

async function saveRecording(
  fastify: FastifyInstance,
  recording: RecordingSession,
  userId: string,
  sessionId: string,
  ip: string,
) {
  const { duration, sizeBytes } = recording.stop()
  await fastify.prisma.recording.create({
    data: { userId, sessionId, filePath: recording.filePath, duration, sizeBytes },
  })
  void fastify.audit(userId, 'recording.stop', { sessionId, duration }, ip)
  void triggerWebhook(fastify, 'recording.completed', { sessionId, duration, sizeBytes }, userId)
  eventBus.publish(userId, {
    type: 'recording.completed',
    timestamp: new Date().toISOString(),
    data: { sessionId, duration, sizeBytes },
  })
}

async function handleTerminal(
  fastify: FastifyInstance,
  socket: WebSocket,
  request: FastifyRequest,
) {
  const pipe = bridge(socket)
  const user = request.user
  if (!user) {
    socket.close(4001, 'Unauthorized')
    return
  }

  const { sessionId } = request.params as { sessionId: string }
  const query = request.query as { inviteToken?: string; record?: string }
  const session = await fastify.prisma.session.findUnique({ where: { id: sessionId } })
  if (!session) {
    socket.close(4004, 'Session not found')
    return
  }

  const isOwner = session.userId === user.id
  if (!isOwner) {
    if (!(await hasInvite(sessionId, user.role, query.inviteToken))) {
      socket.close(4003, 'Forbidden')
      return
    }
    const redisUrl = process.env.REDIS_URL ?? ''
    closeWhenRevoked(socket, redisUrl, linkKey('invite', query.inviteToken ?? ''))
  }

  try {
    await ensureTerminal(fastify, session)
  } catch (error) {
    request.log.error({ error, sessionId }, 'Terminal is not available')
    socket.close(1011, 'Terminal is not available')
    return
  }
  if (socket.readyState !== socket.OPEN) return

  let recording: RecordingSession | null = null
  if (query.record === 'true' && isOwner) {
    recording = startRecording(user.id, sessionId, 80, 24)
    void fastify.audit(user.id, 'recording.start', { sessionId }, request.ip)
  }

  const touch = () => {
    fastify.prisma.session
      .update({ where: { id: sessionId }, data: { lastSeenAt: new Date() } })
      .catch(() => {
        // the session may have been deleted meanwhile
      })
  }
  touch()
  terminalConnectionsTotal.inc({ tool: session.tool })
  const connectionStart = Date.now()
  socket.on('close', () => {
    terminalDuration.observe({ tool: session.tool }, (Date.now() - connectionStart) / 1000)
    touch()
    if (recording) {
      saveRecording(fastify, recording, user.id, sessionId, request.ip).catch((error: unknown) => {
        request.log.error({ error, sessionId }, 'Failed to save recording')
      })
    }
  })

  const decoder = new StringDecoder('utf8')
  pipe.connect(attachTerminal(session), (data) => {
    recording?.write(decoder.write(data))
  })
}

export async function registerTerminalWs(fastify: FastifyInstance) {
  fastify.get('/ws/terminal/:sessionId', { websocket: true }, (socket: WebSocket, request) => {
    handleTerminal(fastify, socket, request).catch((error: unknown) => {
      request.log.error({ error }, 'Terminal connection failed')
      socket.close(1011, 'Internal error')
    })
  })
}
